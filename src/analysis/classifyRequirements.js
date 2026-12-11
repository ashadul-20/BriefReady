const VAGUE_TIMELINE_RE = /^(?:asap|immediately|soon|urgent|urgently)$/i;
const REVISION_CUE_RE = /\b(?:actually|instead|rather|correction|updated|change\s+to|wait)\b/i;
const INITIAL_HISTORY_RE =
  /\b(?:initially|originally|at\s+first|previously|earlier)\s+(?:wanted|planned|thought|asked|requested|had)\b/i;
const FINAL_REVISION_RE =
  /\b(?:final\s+(?:version|website|site|app|platform|product|requirement|decision|scope)|changed\s+(?:our|my)\s+mind|the\s+final\s+requirement\s+is)\b/i;
const EXPLICIT_RETRACTION_RE =
  /\b(?:changed\s+(?:our|my)\s+mind|no\s+longer\s+(?:want|need)|actually,\s*(?:we|i)\s+(?:don't|do\s+not)\s+(?:want|need)|on\s+second\s+thought,\s*(?:we|i)\s+(?:don't|do\s+not)\s+(?:want|need))\b/i;

function normalizeCompareValue(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getClauseTextById(clauses, clauseId) {
  const clause = clauses.find((c) => c.id === clauseId);
  return clause ? clause.text : '';
}

function getRevisionKey(finding) {
  if (finding.category === 'project_type') {
    return `project_type:${normalizeCompareValue(finding.ruleId || finding.value)}`;
  }
  if (finding.category === 'timeline') {
    return `timeline:${finding.milestoneType || 'general'}`;
  }
  if (finding.category === 'budget' && (finding.field === 'budget_amount' || finding.field === 'budget_range')) {
    return 'budget:numeric';
  }
  return `${finding.category}:${finding.field}:${finding.actor ?? 'global'}`;
}

function detectRevisions(findings, clauses, rawRequest) {
  const supersededById = new Map();
  const historyByWinnerId = new Map();

  const groups = new Map();
  for (const f of findings) {
    if (f.category === 'uninterpreted' || f.selfContradictory) continue;
    const key = getRevisionKey(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }

  for (const [, group] of groups) {
    if (group.length < 2) continue;

    for (let i = 0; i < group.length - 1; i += 1) {
      const earlier = group[i];
      if (supersededById.has(earlier.id)) continue;

      const later = group[group.length - 1];
      if (later.id === earlier.id) continue;

      const earlierClause = getClauseTextById(clauses, earlier.clauseId);
      const laterClause = getClauseTextById(clauses, later.clauseId);

      // Slice local prefix before `earlier` and before `later` for intra-clause "We initially wanted X, but the final Y"
      const between =
        typeof rawRequest === 'string' && Number.isInteger(earlier.end) && Number.isInteger(later.start) && later.start >= earlier.end
          ? rawRequest.slice(earlier.end, later.start)
          : '';
      const prefixBeforeEarlier =
        typeof rawRequest === 'string' && Number.isInteger(earlier.start)
          ? rawRequest.slice(Math.max(0, earlier.start - 45), earlier.start)
          : earlierClause;

      const hasHistoricalThenFinal =
        (INITIAL_HISTORY_RE.test(prefixBeforeEarlier) || INITIAL_HISTORY_RE.test(earlierClause)) &&
        (FINAL_REVISION_RE.test(between) || FINAL_REVISION_RE.test(laterClause));

      const hasExplicitRetraction =
        earlier.disposition === 'requested' &&
        later.disposition === 'explicitly_rejected' &&
        EXPLICIT_RETRACTION_RE.test(laterClause);

      if (hasHistoricalThenFinal || hasExplicitRetraction) {
        supersededById.set(earlier.id, {
          supersededBy: later.id,
          reason: `Superseded historical requirement: replaced by later revision ("${later.evidence}").`,
        });
        if (!historyByWinnerId.has(later.id)) {
          historyByWinnerId.set(later.id, []);
        }
        historyByWinnerId.get(later.id).push({
          id: earlier.id,
          value: earlier.value,
          evidence: earlier.evidence,
          start: earlier.start,
          end: earlier.end,
        });
      }
    }
  }

  return { supersededById, historyByWinnerId };
}

const IN_PERSON_PAYMENT_RE =
  /\b(?:in[- ]person|at\s+(?:the\s+)?(?:venue|clinic|restaurant|door|store|counter)|cash\s+on\s+delivery|\bcod\b|pay\s+in\s+cash)\b/i;
const ONLINE_PAYMENT_RE =
  /\b(?:online\s+(?:card\s+)?payments?|card\s+payments?|credit\s+cards?|debit\s+cards?|upi|netbanking|stripe|razorpay|paypal|square|braintree|adyen|paddle|payment\s+gateway)\b/i;
const EXCLUSIVE_ONLY_PAYMENT_RE =
  /\b(?:only\s+(?:accept|pay|in|at|via|using)|(?:pay|paid|accept(?:ed)?)\s+only\s+(?:at|in|via|using)|exclusively|cod\s+only)\b/i;

function classifyPaymentChannel(finding) {
  const hay = `${finding.field ?? ''} ${finding.value ?? ''} ${finding.evidence ?? ''}`;
  if (
    ['cash_on_delivery', 'in_person_payment', 'pay_at_clinic', 'pay_at_venue', 'venue_payment'].includes(
      finding.field
    ) ||
    IN_PERSON_PAYMENT_RE.test(hay)
  ) {
    return 'in_person';
  }
  if (
    ['online_payment', 'online_card_payments', 'card_payment', 'payment_provider'].includes(
      finding.field
    ) ||
    ONLINE_PAYMENT_RE.test(hay)
  ) {
    return 'online';
  }
  return null;
}

function arePaymentFindingsCompatible(group) {
  if (!group.every((f) => f.category === 'payment' || classifyPaymentChannel(f) !== null)) {
    return false;
  }

  const byChannel = new Map();
  for (const f of group) {
    const channel = classifyPaymentChannel(f) || f.field || 'generic';
    if (!byChannel.has(channel)) byChannel.set(channel, []);
    byChannel.get(channel).push(f);
  }

  // Same channel requested and explicitly rejected is a real contradiction
  for (const items of byChannel.values()) {
    const hasReq = items.some((f) => f.disposition === 'requested');
    const hasRej = items.some((f) => f.disposition === 'explicitly_rejected');
    if (hasReq && hasRej) {
      return false;
    }
  }

  // Active exclusive "only" rule vs active different channel is a real contradiction
  const activeRequested = group.filter((f) => f.disposition === 'requested');
  if (activeRequested.length >= 2) {
    const channels = new Set(activeRequested.map((f) => classifyPaymentChannel(f)).filter(Boolean));
    const hasExclusive = activeRequested.some((f) =>
      EXCLUSIVE_ONLY_PAYMENT_RE.test(`${f.value ?? ''} ${f.evidence ?? ''}`)
    );
    if (channels.size > 1 && hasExclusive) {
      return false;
    }
  }

  // Distinct channels where one is confirmed and the other is explicitly excluded/undecided are compatible
  return true;
}

function detectConflicts(findings, clauses, supersededById = new Map()) {
  const conflictByFindingId = new Map();
  let conflictCounter = 0;

  const assignConflict = (items, reason) => {
    if (items.length < 2) {
      return;
    }
    conflictCounter += 1;
    const conflictId = `conflict-${String(conflictCounter).padStart(3, '0')}`;
    for (const item of items) {
      conflictByFindingId.set(item.id, { conflictId, reason });
    }
  };

  const activeFindings = findings.filter(
    (f) => f.category !== 'uninterpreted' && !supersededById.has(f.id)
  );

  // 1. Polarity conflicts: compatible category+field+actor both requested and explicitly_rejected
  const byScopeKey = new Map();
  for (const f of activeFindings) {
    const key =
      f.category === 'project_type'
        ? `project_type:${normalizeCompareValue(f.ruleId || f.value)}`
        : `${f.category}:${f.field}:${f.actor ?? 'global'}`;
    if (!byScopeKey.has(key)) {
      byScopeKey.set(key, []);
    }
    byScopeKey.get(key).push(f);
  }

  for (const [, group] of byScopeKey) {
    const requested = group.filter((f) => f.disposition === 'requested');
    const rejected = group.filter((f) => f.disposition === 'explicitly_rejected');
    if (requested.length > 0 && rejected.length > 0) {
      if (arePaymentFindingsCompatible([...requested, ...rejected])) {
        continue;
      }
      assignConflict(
        [...requested, ...rejected],
        `Conflicting client statements for ${group[0].value || group[0].field}: requested and explicitly rejected in the same request.`
      );
    }
  }

  // Active exclusive payment contradiction ("COD only" vs active "must pay online with Stripe")
  const activePayments = activeFindings.filter(
    (f) =>
      (f.category === 'payment' || classifyPaymentChannel(f) !== null) &&
      f.disposition === 'requested'
  );
  if (activePayments.length >= 2 && !arePaymentFindingsCompatible(activePayments)) {
    assignConflict(
      activePayments,
      `Conflicting payment statements detected (${activePayments.map((f) => `"${f.evidence}"`).join(' vs ')}).`
    );
  }

  // 1b. Intra-actor permission polarity conflicts (same actor allowed and prohibited for same permissionTarget)
  const byActorPermission = new Map();
  for (const f of activeFindings) {
    if (!f.actor || !f.permissionTarget) continue;
    const key = `${f.actor}:${f.permissionTarget}`;
    if (!byActorPermission.has(key)) byActorPermission.set(key, []);
    byActorPermission.get(key).push(f);
  }
  for (const [key, group] of byActorPermission) {
    const allows = group.filter((f) => f.polarity === 'allow');
    const denies = group.filter((f) => f.polarity === 'deny');
    if (allows.length > 0 && denies.length > 0) {
      assignConflict(
        [...allows, ...denies],
        `Conflicting permission statements for ${key.replace(':', ' ')}: allowed and prohibited in the same request.`
      );
    }
  }

  // 1c. Self-contradictory imperative clauses ("Add X, Y even though I haven't requested them")
  const selfContradictoryGroups = new Map();
  for (const f of activeFindings) {
    if (!f.selfContradictory) continue;
    if (!selfContradictoryGroups.has(f.clauseId)) {
      selfContradictoryGroups.set(f.clauseId, []);
    }
    selfContradictoryGroups.get(f.clauseId).push(f);
  }
  for (const [, group] of selfContradictoryGroups) {
    if (group.length >= 2) {
      assignConflict(
        group,
        'Self-contradictory instruction: items are phrased as requested commands while disclaimed as unrequested in the same sentence.'
      );
    }
  }

  // 2. Milestone-aware timeline contradictions (deadlines / durations within compatible milestones)
  const activeTimelines = activeFindings.filter(
    (f) => f.category === 'timeline' && f.disposition !== 'explicitly_rejected'
  );
  if (activeTimelines.length >= 2) {
    const byMilestone = new Map();
    for (const f of activeTimelines) {
      const mType = f.milestoneType || 'general';
      if (!byMilestone.has(mType)) byMilestone.set(mType, []);
      byMilestone.get(mType).push(f);
    }

    for (const [, group] of byMilestone) {
      if (group.length < 2) continue;

      const deadlines = group.filter((f) => f.field === 'deadline');
      const durations = group.filter((f) => f.field === 'duration');

      const distinctDeadlines = new Set(deadlines.map((f) => normalizeCompareValue(f.value)));
      if (distinctDeadlines.size > 1) {
        assignConflict(
          deadlines,
          `Conflicting deadline statements detected (${deadlines.map((f) => `"${f.evidence}"`).join(' vs ')}).`
        );
      }

      const distinctDurations = new Set(durations.map((f) => normalizeCompareValue(f.value)));
      if (distinctDurations.size > 1) {
        assignConflict(
          durations,
          `Conflicting duration statements detected (${durations.map((f) => `"${f.evidence}"`).join(' vs ')}).`
        );
      }

      // Cross-field deadline vs duration conflict across separate clauses or with revision cues
      if (deadlines.length > 0 && durations.length > 0) {
        const hasSeparateClauses =
          new Set(group.map((f) => f.clauseId)).size > 1;
        const hasRevisionCue = group.some((f) =>
          REVISION_CUE_RE.test(getClauseTextById(clauses, f.clauseId))
        );
        if (
          (hasSeparateClauses || hasRevisionCue) &&
          !group.every((f) => conflictByFindingId.has(f.id))
        ) {
          assignConflict(
            group,
            `Conflicting timeline statements detected (${group.map((f) => `"${f.evidence}"`).join(' vs ')}).`
          );
        }
      }
    }
  }

  // 3. Numeric budget contradictions
  const activeBudgets = activeFindings.filter(
    (f) =>
      f.category === 'budget' &&
      (f.field === 'budget_amount' || f.field === 'budget_range') &&
      f.disposition !== 'explicitly_rejected'
  );
  if (new Set(activeBudgets.map((f) => normalizeCompareValue(f.value))).size > 1) {
    assignConflict(
      activeBudgets,
      `Conflicting budget figures detected (${activeBudgets.map((f) => `"${f.evidence}"`).join(' vs ')}).`
    );
  }

  // 4. Page count contradictions (only non-superseded active counts)
  const activePageCounts = activeFindings.filter(
    (f) => f.category === 'scope' && f.field === 'page_count' && f.disposition !== 'explicitly_rejected'
  );
  if (new Set(activePageCounts.map((f) => normalizeCompareValue(f.value))).size > 1) {
    assignConflict(
      activePageCounts,
      `Conflicting page count statements detected (${activePageCounts.map((f) => `"${f.evidence}"`).join(' vs ')}).`
    );
  }

  return conflictByFindingId;
}

function classifySingleFinding(finding, rawRequest, conflictInfo, revisionInfo = null, supersededHistory = null) {
  const hasValidEvidence =
    typeof rawRequest === 'string' &&
    Number.isInteger(finding.start) &&
    Number.isInteger(finding.end) &&
    rawRequest.slice(finding.start, finding.end) === finding.evidence;

  if (!hasValidEvidence) {
    return {
      ...finding,
      status: 'needs_review',
      reason: 'Source evidence offset validation failed; requires manual review.',
      conflictId: null,
    };
  }

  if (revisionInfo) {
    return {
      ...finding,
      status: 'confirmed',
      disposition: 'superseded',
      supersededBy: revisionInfo.supersededBy,
      reason: revisionInfo.reason,
      conflictId: null,
    };
  }

  if (conflictInfo) {
    return {
      ...finding,
      status: 'needs_review',
      reason: conflictInfo.reason,
      conflictId: conflictInfo.conflictId,
    };
  }

  if (finding.selfContradictory) {
    return {
      ...finding,
      status: 'needs_review',
      reason:
        'Self-contradictory request: items are phrased as requested commands while also disclaimed as unrequested in the same sentence.',
      conflictId: null,
    };
  }

  if (finding.isPromptInjection) {
    return {
      ...finding,
      status: 'needs_review',
      reason:
        'Client message contains instruction-like override text; ignored as a system directive and flagged for human review.',
      conflictId: null,
    };
  }

  if (finding.category === 'uninterpreted') {
    return {
      ...finding,
      status: 'needs_review',
      reason: `Cannot safely interpret "${finding.evidence}" into a concrete requirement without guessing client intent.`,
      conflictId: null,
    };
  }

  if (finding.disposition === 'deferred') {
    return {
      ...finding,
      status: 'deferred',
      reason: `Deferred / future-phase scope ("${finding.evidence}") is planned for a later phase, not confirmed for initial delivery.`,
      conflictId: null,
    };
  }

  if (finding.disposition === 'conditional') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Marked as unclear because "${finding.evidence}" is phrased conditionally or as optional.`,
      conflictId: null,
    };
  }

  if (finding.disposition === 'uncertain') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Marked as unclear because "${finding.evidence}" was left undecided or phrased with uncertainty.`,
      conflictId: null,
    };
  }

  if (finding.disposition === 'explicitly_rejected') {
    return {
      ...finding,
      status: 'confirmed',
      ...(supersededHistory ? { supersededHistory } : {}),
      reason: `Confirmed exclusion: the client explicitly rejected ${finding.value}.`,
      conflictId: null,
    };
  }

  // Subjective / ambiguous requested statements -> unclear (Rule D)
  if (finding.category === 'design' && finding.field === 'visual_style') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Subjective design preference ("${finding.evidence}") requires concrete style guidelines or examples.`,
      conflictId: null,
    };
  }

  if (finding.category === 'scope' && finding.field === 'subjective_quality') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Subjective quality expectation ("${finding.evidence}") lacks measurable acceptance criteria.`,
      conflictId: null,
    };
  }

  if (finding.category === 'budget' && finding.field === 'budget_constraint') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Budget statement ("${finding.evidence}") does not specify a concrete amount or range.`,
      conflictId: null,
    };
  }

  if (finding.category === 'timeline' && VAGUE_TIMELINE_RE.test(finding.evidence)) {
    return {
      ...finding,
      status: 'unclear',
      reason: `Timeline phrase ("${finding.evidence}") is relative/urgent and lacks a concrete date or duration.`,
      conflictId: null,
    };
  }

  if (finding.ruleId === 'project_type.website') {
    return {
      ...finding,
      status: 'unclear',
      reason: `Generic project label ("${finding.evidence}") does not specify the website's category or purpose.`,
      conflictId: null,
    };
  }

  // Explicitly requested and clearly defined -> confirmed (Rule A)
  return {
    ...finding,
    status: 'confirmed',
    ...(supersededHistory ? { supersededHistory } : {}),
    reason: `The client explicitly requested ${finding.value}.`,
    conflictId: null,
  };
}

/**
 * Classify extracted candidate findings into confirmed, unclear, or needs_review states,
 * preserving exact evidence, dispositions, revisions, and conflict links.
 *
 * @param {Array<object>} findings
 * @param {string} rawRequest
 * @param {Array<{ id: string, text: string, start: number, end: number }>} [clauses=[]]
 * @returns {Array<object>}
 */
export function classifyRequirements(findings = [], rawRequest = '', clauses = []) {
  if (!Array.isArray(findings) || findings.length === 0) {
    return [];
  }

  const safeClauses = Array.isArray(clauses) ? clauses : [];
  const { supersededById, historyByWinnerId } = detectRevisions(
    findings,
    safeClauses,
    rawRequest
  );
  const conflictMap = detectConflicts(findings, safeClauses, supersededById);

  return findings.map((finding) =>
    classifySingleFinding(
      finding,
      rawRequest,
      conflictMap.get(finding.id) ?? null,
      supersededById.get(finding.id) ?? null,
      historyByWinnerId.get(finding.id) ?? null
    )
  );
}
