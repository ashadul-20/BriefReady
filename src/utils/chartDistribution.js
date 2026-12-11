/**
 * Pure deterministic helper for the 5-category Requirements Distribution chart
 * and Status Summary cards, derived strictly from `viewModel.counts`.
 */

export const DISTRIBUTION_CATEGORIES = Object.freeze([
  {
    key: 'confirmed',
    findingGroupKey: 'confirmed',
    label: 'Confirmed',
    cardTitle: 'Confirmed',
    subtitle: 'Core requirements',
    accordionTitle: 'Confirmed Requirements',
    accordionDescription: 'Well-defined and approved requirements.',
    hex: '#10B981',
    ringClass: 'ring-emerald-200',
    cardBgClass: 'bg-emerald-50/75 border-emerald-200/80 hover:border-emerald-300',
    iconBgClass: 'bg-emerald-500 text-white',
    textAccentClass: 'text-emerald-700',
    expandedHeaderClass: 'bg-emerald-50/70',
    countPillClass: 'bg-emerald-100/90 text-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  {
    key: 'unclear',
    findingGroupKey: 'unclear',
    label: 'Unclear',
    cardTitle: 'Unclear',
    subtitle: 'Need clarification',
    accordionTitle: 'Unclear Requirements',
    accordionDescription: 'Need more details from the client.',
    hex: '#F59E0B',
    ringClass: 'ring-amber-200',
    cardBgClass: 'bg-amber-50/80 border-amber-200/80 hover:border-amber-300',
    iconBgClass: 'bg-amber-500 text-white',
    textAccentClass: 'text-amber-700',
    expandedHeaderClass: 'bg-amber-50/80',
    countPillClass: 'bg-amber-100/90 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  {
    key: 'missing',
    findingGroupKey: 'missing',
    label: 'Missing',
    cardTitle: 'Missing',
    subtitle: 'Not mentioned',
    accordionTitle: 'Missing Requirements',
    accordionDescription: 'Important details not provided.',
    hex: '#3B82F6',
    ringClass: 'ring-blue-200',
    cardBgClass: 'bg-blue-50/75 border-blue-200/80 hover:border-blue-300',
    iconBgClass: 'bg-blue-500 text-white',
    textAccentClass: 'text-blue-700',
    expandedHeaderClass: 'bg-blue-50/70',
    countPillClass: 'bg-blue-100/90 text-blue-800',
    dotClass: 'bg-blue-500',
  },
  {
    key: 'excluded',
    findingGroupKey: 'rejected',
    label: 'Excluded',
    cardTitle: 'Excluded',
    subtitle: 'Not in scope',
    accordionTitle: 'Excluded Items',
    accordionDescription: 'Explicitly out of scope.',
    hex: '#EF4444',
    ringClass: 'ring-rose-200',
    cardBgClass: 'bg-rose-50/75 border-rose-200/80 hover:border-rose-300',
    iconBgClass: 'bg-rose-500 text-white',
    textAccentClass: 'text-rose-700',
    expandedHeaderClass: 'bg-rose-50/70',
    countPillClass: 'bg-rose-100/90 text-rose-800',
    dotClass: 'bg-rose-500',
  },
  {
    key: 'superseded',
    findingGroupKey: 'superseded',
    label: 'Superseded',
    cardTitle: 'Superseded',
    subtitle: 'Replaced decision',
    accordionTitle: 'Superseded Decisions',
    accordionDescription: 'Updated requirements.',
    hex: '#8B5CF6',
    ringClass: 'ring-violet-200',
    cardBgClass: 'bg-violet-50/75 border-violet-200/80 hover:border-violet-300',
    iconBgClass: 'bg-violet-500 text-white',
    textAccentClass: 'text-violet-700',
    expandedHeaderClass: 'bg-violet-50/75',
    countPillClass: 'bg-violet-100/90 text-violet-800',
    dotClass: 'bg-violet-500',
  },
]);

function safeNonNegativeInt(val) {
  return Number.isFinite(val) && val > 0 ? Math.trunc(val) : 0;
}

/**
 * Compute exact 5-category counts, total, percentages (1 decimal place),
 * and normalized SVG circle stroke-dash geometry for the donut chart.
 *
 * Counts are mapped strictly from existing `viewModel.counts`:
 * - confirmed  -> counts.confirmed
 * - unclear    -> counts.unclear
 * - missing    -> counts.missing
 * - excluded   -> counts.rejected
 * - superseded -> counts.superseded
 *
 * @param {object | null | undefined} counts
 * @returns {{
 *   total: number,
 *   nonZeroCount: number,
 *   segments: Array<object>
 * }}
 */
export function buildRequirementsDistribution(counts = {}) {
  const safe = counts ?? {};
  const rawCounts = {
    confirmed: safeNonNegativeInt(safe.confirmed),
    unclear: safeNonNegativeInt(safe.unclear),
    missing: safeNonNegativeInt(safe.missing),
    excluded: safeNonNegativeInt(safe.rejected),
    superseded: safeNonNegativeInt(safe.superseded),
  };

  const total =
    rawCounts.confirmed +
    rawCounts.unclear +
    rawCounts.missing +
    rawCounts.excluded +
    rawCounts.superseded;

  const nonZeroEntries = DISTRIBUTION_CATEGORIES.filter((cat) => rawCounts[cat.key] > 0);
  const nonZeroCount = nonZeroEntries.length;

  let cumulativeFraction = 0;
  const segments = DISTRIBUTION_CATEGORIES.map((cat) => {
    const count = rawCounts[cat.key];
    const ratio = total > 0 ? count / total : 0;
    const percentage = total > 0 ? Math.round(ratio * 1000) / 10 : 0;
    const formattedPercentage = `${percentage.toFixed(1)}%`;
    const startFraction = cumulativeFraction;
    cumulativeFraction += ratio;

    return {
      ...cat,
      count,
      ratio,
      percentage,
      formattedPercentage,
      startFraction,
      endFraction: cumulativeFraction,
    };
  });

  return {
    total,
    nonZeroCount,
    segments,
  };
}
