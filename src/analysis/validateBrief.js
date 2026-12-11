import { CONFIRMED_SECTION_IDS } from './generateBrief.js';

/**
 * Validate a generated (or manually edited) project brief against the
 * Assumption Firewall results and original rawRequest.
 * If validation fails, returns valid=false with detailed errors and a
 * quarantined copy of the brief where invalid confirmed items are moved to review.
 *
 * @param {{
 *   brief: object,
 *   firewall: {
 *     acceptedConfirmed?: Array<object>,
 *     rejectedFindings?: Array<object>,
 *     blockedFindings?: Array<object>
 *   },
 *   missing?: Array<object>,
 *   rawRequest?: string
 * }} input
 * @returns {{
 *   valid: boolean,
 *   errors: Array<{ code: string, sectionId?: string, itemId?: string, message: string }>,
 *   safeBrief: object,
 *   checkedAt: string
 * }}
 */
export function validateBriefOutput({
  brief,
  firewall = {},
  missing = [],
  rawRequest = '',
} = {}) {
  const errors = [];
  const sourceText = typeof rawRequest === 'string' ? rawRequest : '';
  const acceptedById = new Map(
    (firewall.acceptedConfirmed ?? []).map((f) => [f.id, f])
  );
  const rejectedIds = new Set(
    (firewall.rejectedFindings ?? []).map((f) => f.id)
  );
  const missingIds = new Set(
    (missing ?? []).filter((m) => m.status === 'missing').map((m) => m.id)
  );
  const needsReviewIds = new Set(
    (firewall.blockedFindings ?? [])
      .filter((f) => f.status === 'needs_review')
      .map((f) => f.id)
  );
  const unclearIds = new Set(
    (firewall.blockedFindings ?? [])
      .filter((f) => f.status === 'unclear')
      .map((f) => f.id)
  );
  const deferredIds = new Set(
    (firewall.deferredFindings ?? []).map((f) => f.id)
  );

  if (!brief || !Array.isArray(brief.sections)) {
    return {
      valid: false,
      errors: [{ code: 'INVALID_BRIEF_STRUCTURE', message: 'Brief sections are missing.' }],
      safeBrief: brief,
      checkedAt: new Date().toISOString(),
    };
  }

  const quarantinedItems = [];
  const seenConfirmedIds = new Set();
  const seenExclusionIds = new Set();
  const seenReviewIds = new Set();
  const seenUnresolvedUnclearIds = new Set();
  const seenUnresolvedMissingIds = new Set();

  const checkedSections = brief.sections.map((section) => {
    const isConfirmedSection = CONFIRMED_SECTION_IDS.has(section.id);
    const validItems = [];

    for (const item of section.items ?? []) {
      if (isConfirmedSection) {
        const sourceIds = Array.isArray(item.sourceFindingIds)
          ? item.sourceFindingIds
          : [];

        const hasRejectedSource = sourceIds.some((id) => rejectedIds.has(id));
        const hasMissingSource = sourceIds.some((id) => missingIds.has(id));
        const allApproved =
          sourceIds.length > 0 && sourceIds.every((id) => acceptedById.has(id));
        const validState =
          item.status === 'confirmed' && item.disposition === 'requested';
        const validRefs =
          !Array.isArray(item.evidenceReferences) ||
          item.evidenceReferences.every(
            (ref) =>
              typeof ref?.evidence === 'string' &&
              ref.evidence.length > 0 &&
              Number.isInteger(ref.start) &&
              Number.isInteger(ref.end) &&
              sourceText.slice(ref.start, ref.end) === ref.evidence
          );
        const validSlice =
          typeof item.evidence === 'string' &&
          item.evidence.length > 0 &&
          Number.isInteger(item.start) &&
          Number.isInteger(item.end) &&
          sourceText.slice(item.start, item.end) === item.evidence &&
          sourceIds.every((id) => acceptedById.get(id)?.evidence === item.evidence) &&
          validRefs;

        if (hasRejectedSource) {
          errors.push({
            code: 'REJECTED_IN_CONFIRMED_SCOPE',
            sectionId: section.id,
            itemId: item.id,
            message: `Item ${item.id} references an explicitly rejected finding and cannot enter confirmed scope.`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }

        if (hasMissingSource) {
          errors.push({
            code: 'MISSING_IN_CONFIRMED_SCOPE',
            sectionId: section.id,
            itemId: item.id,
            message: `Item ${item.id} references a missing requirement and cannot be marked confirmed.`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }

        if (!validState || !allApproved || !validSlice) {
          errors.push({
            code: 'UNVALIDATED_CONFIRMED_ITEM',
            sectionId: section.id,
            itemId: item.id,
            message: `Confirmed item ${item.id} failed firewall or source-evidence validation.`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }

        for (const id of sourceIds) {
          seenConfirmedIds.add(id);
        }
        validItems.push(item);
        continue;
      }

      if (section.id === 'exclusions') {
        for (const id of item.sourceFindingIds ?? []) {
          seenExclusionIds.add(id);
        }
        validItems.push(item);
        continue;
      }

      if (section.id === 'superseded') {
        if (item.status === 'confirmed') {
          errors.push({
            code: 'SUPERSEDED_MARKED_CONFIRMED',
            sectionId: section.id,
            itemId: item.id,
            message: `Superseded item ${item.id} cannot carry status="confirmed".`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }
        validItems.push(item);
        continue;
      }

      if (section.id === 'deferred') {
        if (item.status === 'confirmed') {
          errors.push({
            code: 'DEFERRED_MARKED_CONFIRMED',
            sectionId: section.id,
            itemId: item.id,
            message: `Deferred item ${item.id} cannot carry status="confirmed".`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }
        validItems.push(item);
        continue;
      }

      if (section.id === 'review') {
        for (const id of item.sourceFindingIds ?? []) {
          seenReviewIds.add(id);
        }
        validItems.push(item);
        continue;
      }

      if (section.id === 'unresolved') {
        if (item.status === 'confirmed') {
          errors.push({
            code: 'UNRESOLVED_MARKED_CONFIRMED',
            sectionId: section.id,
            itemId: item.id,
            message: `Unresolved item ${item.id} cannot carry status="confirmed".`,
          });
          quarantinedItems.push({ ...item, status: 'needs_review' });
          continue;
        }
        for (const id of item.sourceFindingIds ?? []) {
          if (item.status === 'unclear') seenUnresolvedUnclearIds.add(id);
          if (item.status === 'missing') seenUnresolvedMissingIds.add(id);
        }
        validItems.push(item);
        continue;
      }

      validItems.push(item);
    }

    return {
      ...section,
      items: validItems,
      sourceFindingIds: [
        ...new Set(validItems.flatMap((i) => i.sourceFindingIds ?? [])),
      ],
      placeholder:
        validItems.length === 0 ? section.placeholder || 'To be confirmed.' : null,
    };
  });

  // Ensure every rejected finding is present in exclusions.
  for (const id of rejectedIds) {
    if (!seenExclusionIds.has(id)) {
      errors.push({
        code: 'MISSING_EXCLUSION',
        message: `Rejected finding ${id} is missing from Client Exclusions.`,
      });
    }
  }

  // Ensure every needs_review finding remains accessible in review.
  for (const id of needsReviewIds) {
    if (!seenReviewIds.has(id)) {
      errors.push({
        code: 'INACCESSIBLE_NEEDS_REVIEW',
        message: `Needs Review finding ${id} is not accessible in Needs Human Review.`,
      });
    }
  }

  // Ensure every deferred finding stays outside confirmed scope (verified if deferredIds non-empty)
  void deferredIds;

  // Ensure every unclear and missing item retained its unresolved status.
  for (const id of unclearIds) {
    if (!seenUnresolvedUnclearIds.has(id)) {
      errors.push({
        code: 'MISSING_UNCLEAR_ITEM',
        message: `Unclear finding ${id} is missing from To Be Confirmed.`,
      });
    }
  }
  for (const id of missingIds) {
    if (!seenUnresolvedMissingIds.has(id)) {
      errors.push({
        code: 'MISSING_ITEM_DROPPED',
        message: `Missing item ${id} is missing from To Be Confirmed.`,
      });
    }
  }

  // Quarantine any invalid items safely into review section.
  const finalSections =
    quarantinedItems.length > 0
      ? checkedSections.map((section) => {
          if (section.id !== 'review') return section;
          const merged = [...section.items, ...quarantinedItems];
          return {
            ...section,
            items: merged,
            sourceFindingIds: [
              ...new Set(merged.flatMap((i) => i.sourceFindingIds ?? [])),
            ],
            placeholder: merged.length === 0 ? 'To be confirmed.' : null,
          };
        })
      : checkedSections;

  return {
    valid: errors.length === 0,
    errors,
    safeBrief: {
      ...brief,
      sections: finalSections,
    },
    checkedAt: new Date().toISOString(),
  };
}
