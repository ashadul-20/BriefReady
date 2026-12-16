import { isRangeInsideGeneratedHeader } from './conversationThread.js';

const VAGUE_TIMELINE_RE = /^(?:asap|immediately|soon|urgent|urgently)$/i;

function isValidSingleSpan(evidence, start, end, rawRequest) {
  if (typeof rawRequest !== 'string' || rawRequest.length === 0) {
    return false;
  }
  if (typeof evidence !== 'string' || evidence.trim().length === 0) {
    return false;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    return false;
  }
  if (start < 0 || end <= start || end > rawRequest.length) {
    return false;
  }
  return rawRequest.slice(start, end) === evidence;
}

function isValidEvidenceRange(finding, rawRequest) {
  if (!isValidSingleSpan(finding?.evidence, finding?.start, finding?.end, rawRequest)) {
    return false;
  }
  if (Array.isArray(finding.evidenceReferences)) {
    return finding.evidenceReferences.every((ref) =>
      isValidSingleSpan(ref?.evidence, ref?.start, ref?.end, rawRequest)
    );
  }
  return true;
}

function isSubjectiveOrAmbiguous(finding) {
  if (finding.category === 'design' && finding.field === 'visual_style') {
    return true;
  }
  if (finding.category === 'scope' && finding.field === 'subjective_quality') {
    return true;
  }
  if (finding.category === 'budget' && finding.field === 'budget_constraint') {
    return true;
  }
  if (
    finding.category === 'timeline' &&
    typeof finding.evidence === 'string' &&
    VAGUE_TIMELINE_RE.test(finding.evidence)
  ) {
    return true;
  }
  if (finding.ruleId === 'project_type.website') {
    return true;
  }
  return false;
}

/**
 * Independently validate all extracted/classified findings and missing items
 * before anything enters the confirmed project scope.
 *
 * @param {{
 *   findings?: Array<object>,
 *   missing?: Array<object>,
 *   rawRequest?: string
 * }} input
 * @returns {{
 *   acceptedConfirmed: Array<object>,
 *   excludedItems: Array<object>,
 *   rejectedFindings: Array<object>,
 *   blockedFindings: Array<object>,
 *   validationIssues: Array<{ findingId: string, code: string, message: string }>
 * }}
 */
export function runAssumptionFirewall({
  findings = [],
  missing = [],
  rawRequest = '',
  conversationMeta = null,
} = {}) {
  const safeFindings = Array.isArray(findings) ? findings : [];
  const safeMissing = Array.isArray(missing) ? missing : [];
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const messageSpans = Array.isArray(conversationMeta?.messageSpans)
    ? conversationMeta.messageSpans
    : [];

  const acceptedConfirmed = [];
  const rejectedFindings = [];
  const excludedItems = [];
  const blockedFindings = [];
  const supersededFindings = [];
  const deferredFindings = [];
  const validationIssues = [];

  for (const finding of safeFindings) {
    if (!finding || typeof finding !== 'object') {
      continue;
    }

    const id = finding.id ?? 'unknown';

    // Rule 9: Missing items must never enter confirmed scope.
    if (finding.status === 'missing' || finding.disposition === 'unknown') {
      if (finding.status === 'confirmed') {
        validationIssues.push({
          findingId: id,
          code: 'MISSING_MARKED_CONFIRMED',
          message: `Finding ${id} has unknown disposition and cannot be marked confirmed.`,
        });
      }
      blockedFindings.push({
        ...finding,
        status: 'needs_review',
        firewallStatus: 'blocked',
        firewallReason: 'Missing or unknown-disposition item cannot enter confirmed scope.',
      });
      continue;
    }

    // Rules 2, 3, 4, 5: Independent evidence & offset verification.
    if (
      !isValidEvidenceRange(finding, sourceText) ||
      isRangeInsideGeneratedHeader(messageSpans, finding?.start, finding?.end)
    ) {
      const reason =
        'Evidence validation failed: evidence must be a non-empty exact substring at [start, end) in rawRequest.';
      validationIssues.push({
        findingId: id,
        code: 'INVALID_EVIDENCE',
        message: reason,
      });
      blockedFindings.push({
        ...finding,
        status: 'needs_review',
        firewallStatus: 'blocked',
        firewallReason: reason,
        reason,
      });
      continue;
    }

    // Rules 11, 12: Contradictions, prompt injections, self-contradictions, and uninterpretable statements must stay in needs_review.
    if (
      finding.category === 'uninterpreted' ||
      finding.selfContradictory ||
      finding.isPromptInjection ||
      Boolean(finding.conflictId) ||
      finding.status === 'needs_review'
    ) {
      if (finding.status === 'confirmed') {
        validationIssues.push({
          findingId: id,
          code: 'UNSUPPORTED_CONFIRMATION',
          message: `Finding ${id} is conflicted or uninterpretable and cannot enter confirmed scope.`,
        });
      }
      blockedFindings.push({
        ...finding,
        status: 'needs_review',
        firewallStatus: 'blocked_needs_review',
        firewallReason:
          finding.reason ||
          'Contradictory or uninterpretable finding requires human review.',
      });
      continue;
    }

    // Historical superseded items remain recorded as context outside confirmed scope.
    if (finding.disposition === 'superseded') {
      supersededFindings.push({
        ...finding,
        status: 'confirmed',
        disposition: 'superseded',
      });
      continue;
    }

    // Rules 6, 7: Explicitly rejected items go only to exclusions, never confirmed scope.
    if (finding.disposition === 'explicitly_rejected') {
      const rejected = {
        ...finding,
        status: 'confirmed',
        disposition: 'explicitly_rejected',
      };
      rejectedFindings.push(rejected);
      excludedItems.push({
        id: `excl-${rejectedFindings.length.toString().padStart(3, '0')}`,
        field: rejected.field,
        category: rejected.category,
        value: rejected.value,
        evidence: rejected.evidence,
        start: rejected.start,
        end: rejected.end,
        clauseId: rejected.clauseId,
        ruleId: rejected.ruleId,
        sourceFindingIds: [rejected.id],
        ...(rejected.messageAttribution ? { messageAttribution: rejected.messageAttribution } : {}),
        reason: rejected.reason || 'Explicitly rejected by the client.',
      });
      continue;
    }

    // Deferred future-phase items remain outside confirmed scope without entering exclusions.
    if (finding.disposition === 'deferred' || finding.status === 'deferred') {
      if (finding.status === 'confirmed') {
        validationIssues.push({
          findingId: id,
          code: 'DEFERRED_MARKED_CONFIRMED',
          message: `Finding ${id} ("${finding.evidence}") is deferred/future-phase and cannot be confirmed for current scope.`,
        });
      }
      deferredFindings.push({
        ...finding,
        status: 'deferred',
        disposition: 'deferred',
      });
      continue;
    }

    // Rules 8, 10: Conditional, uncertain, or subjective findings must stay unresolved.
    if (
      finding.disposition === 'conditional' ||
      finding.disposition === 'uncertain' ||
      finding.status === 'unclear' ||
      isSubjectiveOrAmbiguous(finding)
    ) {
      if (finding.status === 'confirmed') {
        validationIssues.push({
          findingId: id,
          code: 'AMBIGUOUS_MARKED_CONFIRMED',
          message: `Finding ${id} ("${finding.evidence}") is conditional, uncertain, or subjective and cannot be confirmed.`,
        });
      }
      blockedFindings.push({
        ...finding,
        status: 'unclear',
        firewallStatus: 'blocked_unclear',
        firewallReason:
          finding.reason ||
          'Conditional, uncertain, or subjective requirement cannot be treated as confirmed.',
      });
      continue;
    }

    // Rule 1: Only strictly validated requested + confirmed findings enter confirmed scope.
    if (finding.status === 'confirmed' && finding.disposition === 'requested') {
      if (
        finding.messageAttribution?.speaker === 'developer' &&
        finding.clientAccepted !== true
      ) {
        const devReason = `Developer/Team suggestion in Message #${finding.messageAttribution.messageNumber} has not been explicitly confirmed by the client.`;
        validationIssues.push({
          findingId: id,
          code: 'UNCONFIRMED_DEVELOPER_SUGGESTION',
          message: devReason,
        });
        blockedFindings.push({
          ...finding,
          status: 'unclear',
          disposition: 'conditional',
          firewallStatus: 'blocked_unconfirmed_suggestion',
          firewallReason: devReason,
          reason: devReason,
        });
        continue;
      }

      acceptedConfirmed.push({
        ...finding,
        status: 'confirmed',
        disposition: 'requested',
      });
      continue;
    }

    // Fail-safe catch-all: anything unrecognized is blocked to needs_review.
    const fallbackReason = `Unsupported finding state (status=${finding.status}, disposition=${finding.disposition}) blocked by Assumption Firewall.`;
    validationIssues.push({
      findingId: id,
      code: 'UNSUPPORTED_STATE',
      message: fallbackReason,
    });
    blockedFindings.push({
      ...finding,
      status: 'needs_review',
      firewallStatus: 'blocked',
      firewallReason: fallbackReason,
      reason: fallbackReason,
    });
  }

  // Rule 9: Independently verify missing items never pose as confirmed.
  for (const item of safeMissing) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    if (item.status !== 'missing' || item.evidence !== null || item.value !== null) {
      validationIssues.push({
        findingId: item.id ?? 'missing-unknown',
        code: 'INVALID_MISSING_ITEM',
        message: 'Missing item must have status="missing", evidence=null, and value=null.',
      });
    }
  }

  return {
    acceptedConfirmed,
    excludedItems,
    rejectedFindings,
    blockedFindings,
    supersededFindings,
    deferredFindings,
    validationIssues,
  };
}
