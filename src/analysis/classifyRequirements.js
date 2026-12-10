const VAGUE_TIMELINE_RE = /^(?:asap|immediately|soon|urgent|urgently)$/i;
const REVISION_CUE_RE = /\b(?:actually|instead|rather|correction|updated|change\s+to|wait)\b/i;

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

function detectConflicts(findings, clauses) {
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

  // 1. Polarity conflicts: same category+field both requested and explicitly_rejected
  const byCategoryField = new Map();
  for (const f of findings) {
    if (f.category === 'uninterpreted') continue;
    const key = `${f.category}:${f.field}`;
    if (!byCategoryField.has(key)) {
      byCategoryField.set(key, []);
    }
    byCategoryField.get(key).push(f);
  }

  for (const [, group] of byCategoryField) {
    const requested = group.filter((f) => f.disposition === 'requested');
    const rejected = group.filter((f) => f.disposition === 'explicitly_rejected');
    if (requested.length > 0 && rejected.length > 0) {
      assignConflict(
        [...requested, ...rejected],
        `Conflicting client statements for ${group[0].field}: requested and explicitly rejected in the same request.`
      );
    }
  }

  // 2. Timeline contradictions (deadlines / durations)
  const activeTimelines = findings.filter(
    (f) => f.category === 'timeline' && f.disposition !== 'explicitly_rejected'
  );
  if (activeTimelines.length >= 2) {
    const deadlines = activeTimelines.filter((f) => f.field === 'deadline');
    const durations = activeTimelines.filter((f) => f.field === 'duration');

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
        new Set(activeTimelines.map((f) => f.clauseId)).size > 1;
      const hasRevisionCue = activeTimelines.some((f) =>
        REVISION_CUE_RE.test(getClauseTextById(clauses, f.clauseId))
      );
      if (
        (hasSeparateClauses || hasRevisionCue) &&
        !activeTimelines.every((f) => conflictByFindingId.has(f.id))
      ) {
        assignConflict(
          activeTimelines,
          `Conflicting timeline statements detected (${activeTimelines.map((f) => `"${f.evidence}"`).join(' vs ')}).`
        );
      }
    }
  }

  // 3. Numeric budget contradictions
  const activeBudgets = findings.filter(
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

  // 4. Page count contradictions
  const activePageCounts = findings.filter(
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

function classifySingleFinding(finding, rawRequest, conflictInfo) {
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

  if (conflictInfo) {
    return {
      ...finding,
      status: 'needs_review',
      reason: conflictInfo.reason,
      conflictId: conflictInfo.conflictId,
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
    reason: `The client explicitly requested ${finding.value}.`,
    conflictId: null,
  };
}

/**
 * Classify extracted candidate findings into confirmed, unclear, or needs_review states,
 * preserving exact evidence, dispositions, and conflict links.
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
  const conflictMap = detectConflicts(findings, safeClauses);

  return findings.map((finding) =>
    classifySingleFinding(finding, rawRequest, conflictMap.get(finding.id) ?? null)
  );
}
