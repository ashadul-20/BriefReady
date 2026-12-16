import {
  isRangeInsideGeneratedHeader,
  resolveEvidenceMessageAttribution,
} from './conversationThread.js';

const CLIENT_ACCEPTANCE_RE =
  /\b(?:yes|agreed|approve[d]?|confirmed|sounds\s+good|go\s+ahead|let'?s\s+(?:do|use|include|add)|we\s+want\s+that|works\s+for\s+us|please\s+(?:add|include)\s+(?:that|it))\b/i;

const EXPLICIT_CORRECTION_CUE_RE =
  /\b(?:ignore\s+(?:my\s+|our\s+)?earlier|instead(?:\s+of)?|actually|switch(?:ing)?\s+to|change[d]?\s+(?:to|from)|replace[d]?\s+(?:by|with)|no\s+longer\s+(?:want|need)|forget\s+(?:the\s+)?earlier|rather\s+than|update:)\b/i;

/**
 * Remove any clause whose span overlaps a generated conversation message header
 * (`[Message N | Speaker ...]`) so metadata is never extracted as client evidence.
 *
 * @param {Array<object>} clauses
 * @param {Array<object>} [messageSpans=[]]
 * @returns {Array<object>}
 */
export function filterHeaderClauses(clauses = [], messageSpans = []) {
  if (!Array.isArray(clauses) || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return Array.isArray(clauses) ? clauses : [];
  }

  return clauses.filter(
    (clause) =>
      clause &&
      !isRangeInsideGeneratedHeader(messageSpans, clause.start, clause.end)
  );
}

function isSuggestionAcceptedByLaterClientMessage(finding, allFindings, messageSpans, rawRequest) {
  if (!finding || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return false;
  }

  const hasLaterConfirmedClientMatch = allFindings.some((other) => {
    if (!other || other.id === finding.id) return false;
    if (other.field !== finding.field) return false;
    if (other.status !== 'confirmed' || other.disposition !== 'requested') return false;
    const otherAttr = resolveEvidenceMessageAttribution(messageSpans, other.start, other.end);
    return Boolean(otherAttr && otherAttr.speaker === 'client' && other.start > finding.end);
  });

  if (hasLaterConfirmedClientMatch) {
    return true;
  }

  const fieldWords = String(finding.field ?? '')
    .split('_')
    .filter((w) => w.length >= 3);

  return messageSpans.some((span) => {
    if (span.speaker !== 'client' || span.textStart <= finding.end) {
      return false;
    }
    const msgText =
      typeof rawRequest === 'string'
        ? rawRequest.slice(span.textStart, span.textEnd)
        : '';
    if (!CLIENT_ACCEPTANCE_RE.test(msgText)) {
      return false;
    }
    if (fieldWords.length === 0) {
      return false;
    }
    const lower = msgText.toLowerCase();
    return fieldWords.some((word) => lower.includes(word.toLowerCase()));
  });
}

/**
 * Attach exact message attribution (`messageId`, `messageNumber`, `speaker`,
 * `timestamp`, `localStart`, `localEnd`) to findings and enforce that
 * Developer/Team suggestions cannot become confirmed scope unless explicitly
 * accepted by a Client message.
 *
 * @param {Array<object>} findings
 * @param {Array<object>} messageSpans
 * @param {string} [rawRequest='']
 * @returns {Array<object>}
 */
export function applyConversationAttribution(findings = [], messageSpans = [], rawRequest = '') {
  if (!Array.isArray(findings) || !Array.isArray(messageSpans) || messageSpans.length === 0) {
    return Array.isArray(findings) ? findings : [];
  }

  const mapped = [];

  for (const finding of findings) {
    if (!finding || typeof finding !== 'object') {
      continue;
    }

    if (isRangeInsideGeneratedHeader(messageSpans, finding.start, finding.end)) {
      // Never allow generated message headers to become client evidence or uninterpreted noise.
      if (finding.category === 'uninterpreted') {
        continue;
      }
      mapped.push({
        ...finding,
        status: 'needs_review',
        reason: 'Evidence span overlapped generated message header and was blocked.',
      });
      continue;
    }

    const attribution = resolveEvidenceMessageAttribution(
      messageSpans,
      finding.start,
      finding.end
    );

    const evidenceReferences = Array.isArray(finding.evidenceReferences)
      ? finding.evidenceReferences.map((ref) => {
          const refAttr = resolveEvidenceMessageAttribution(
            messageSpans,
            ref?.start,
            ref?.end
          );
          return refAttr ? { ...ref, messageAttribution: refAttr } : ref;
        })
      : finding.evidenceReferences;

    if (
      attribution &&
      attribution.speaker === 'developer' &&
      finding.status === 'confirmed' &&
      finding.disposition === 'requested'
    ) {
      const accepted = isSuggestionAcceptedByLaterClientMessage(
        finding,
        findings,
        messageSpans,
        rawRequest
      );

      if (!accepted) {
        mapped.push({
          ...finding,
          status: 'unclear',
          disposition: 'conditional',
          clientAccepted: false,
          messageAttribution: attribution,
          evidenceReferences,
          reason: `Suggested by Developer/Team in Message #${attribution.messageNumber}; awaiting explicit client confirmation.`,
        });
        continue;
      }

      mapped.push({
        ...finding,
        clientAccepted: true,
        messageAttribution: attribution,
        evidenceReferences,
      });
      continue;
    }

    mapped.push({
      ...finding,
      ...(attribution ? { messageAttribution: attribution } : {}),
      evidenceReferences,
    });
  }

  return mapped;
}

/**
 * In deterministic multi-message analysis, convert an earlier client conflict into
 * `superseded` ONLY when a later client message contains explicit correction or
 * replacement wording. Otherwise keep both as `needs_review` with `conflictId`.
 *
 * @param {Array<object>} findings
 * @param {Array<object>} messageSpans
 * @param {string} rawRequest
 * @returns {Array<object>}
 */
export function reconcileConversationCorrections(findings = [], messageSpans = [], rawRequest = '') {
  if (!Array.isArray(findings) || !Array.isArray(messageSpans) || messageSpans.length < 2) {
    return Array.isArray(findings) ? findings : [];
  }

  const byConflict = new Map();
  for (const f of findings) {
    if (f?.conflictId && f.status === 'needs_review') {
      const list = byConflict.get(f.conflictId) ?? [];
      list.push(f);
      byConflict.set(f.conflictId, list);
    }
  }

  const updates = new Map();

  for (const [, group] of byConflict.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => a.start - b.start);
    const earlier = sorted[0];
    const later = sorted[sorted.length - 1];

    const earlierAttr = earlier.messageAttribution ?? resolveEvidenceMessageAttribution(messageSpans, earlier.start, earlier.end);
    const laterAttr = later.messageAttribution ?? resolveEvidenceMessageAttribution(messageSpans, later.start, later.end);

    if (!earlierAttr || !laterAttr || earlierAttr.messageNumber === laterAttr.messageNumber) {
      continue;
    }
    if (earlierAttr.speaker !== 'client' || laterAttr.speaker !== 'client') {
      continue;
    }

    const laterSpan = messageSpans.find((s) => s.messageNumber === laterAttr.messageNumber);
    const laterMessageText = laterSpan
      ? rawRequest.slice(laterSpan.textStart, laterSpan.textEnd)
      : '';

    if (!EXPLICIT_CORRECTION_CUE_RE.test(laterMessageText)) {
      continue;
    }

    updates.set(earlier.id, {
      ...earlier,
      status: 'confirmed',
      disposition: 'superseded',
      conflictId: null,
      supersededBy: later.id,
      reason: `Superseded by Message #${laterAttr.messageNumber} (${later.evidence}).`,
    });

    const laterDisposition =
      later.ruleId?.endsWith('.negated') || /\b(?:don't|do\s+not|no\s+longer|without|exclude)\b/i.test(later.evidence ?? '')
        ? 'explicitly_rejected'
        : 'requested';

    updates.set(later.id, {
      ...later,
      status: 'confirmed',
      disposition: laterDisposition,
      conflictId: null,
      reason: `Confirmed client correction from Message #${laterAttr.messageNumber}.`,
    });
  }

  if (updates.size === 0) {
    return findings;
  }

  return findings.map((f) => updates.get(f.id) ?? f);
}
