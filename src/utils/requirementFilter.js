export const STATUS_FILTER_OPTIONS = Object.freeze([
  { key: 'all', groupKey: null, label: 'All' },
  { key: 'confirmed', groupKey: 'confirmed', label: 'Confirmed' },
  { key: 'unclear', groupKey: 'unclear', label: 'Unclear' },
  { key: 'missing', groupKey: 'missing', label: 'Missing' },
  { key: 'excluded', groupKey: 'rejected', label: 'Excluded' },
  { key: 'superseded', groupKey: 'superseded', label: 'Superseded' },
  { key: 'deferred', groupKey: 'deferred', label: 'Deferred' },
  { key: 'needsReview', groupKey: 'needsReview', label: 'Needs Review' },
]);

export function matchesRequirementSearch(item, rawQuery) {
  const q = String(rawQuery ?? '').trim().toLowerCase();
  if (!q) return true;
  if (!item || typeof item !== 'object') return false;

  const fieldsToSearch = [
    item.value,
    item.field,
    item.reason,
    item.evidence,
    item.actor,
    item.action,
    item.object,
  ];

  if (Array.isArray(item.evidenceReferences)) {
    for (const ref of item.evidenceReferences) {
      if (ref?.evidence) {
        fieldsToSearch.push(ref.evidence);
      }
    }
  }

  return fieldsToSearch.some(
    (val) => typeof val === 'string' && val.toLowerCase().includes(q)
  );
}

/**
 * Filter grouped findings by search query and optional status filter
 * without mutating or deleting underlying requirements.
 *
 * @param {object} groupedFindings
 * @param {{ query?: string, statusFilter?: string | null }} [options]
 * @returns {{
 *   filteredGroups: object,
 *   totalMatchingCount: number,
 *   sectionCounts: object,
 *   hasSearch: boolean,
 *   hasStatusFilter: boolean
 * }}
 */
export function filterGroupedFindings(
  groupedFindings = {},
  { query = '', statusFilter = null } = {}
) {
  const cleanQuery = String(query ?? '').trim();
  const hasSearch = cleanQuery.length > 0;
  const activeOption =
    STATUS_FILTER_OPTIONS.find(
      (opt) => opt.key !== 'all' && opt.key === statusFilter
    ) ?? null;
  const hasStatusFilter = Boolean(activeOption);

  const filteredGroups = {};
  const sectionCounts = {};
  let totalMatchingCount = 0;

  for (const opt of STATUS_FILTER_OPTIONS) {
    if (!opt.groupKey) continue;
    const rawItems = Array.isArray(groupedFindings?.[opt.groupKey])
      ? groupedFindings[opt.groupKey]
      : [];

    if (hasStatusFilter && opt.key !== activeOption.key) {
      filteredGroups[opt.groupKey] = [];
      sectionCounts[opt.key] = 0;
      continue;
    }

    const matched = hasSearch
      ? rawItems.filter((item) => matchesRequirementSearch(item, cleanQuery))
      : rawItems;

    filteredGroups[opt.groupKey] = matched;
    sectionCounts[opt.key] = matched.length;
    totalMatchingCount += matched.length;
  }

  return {
    filteredGroups,
    totalMatchingCount,
    sectionCounts,
    hasSearch,
    hasStatusFilter,
  };
}
