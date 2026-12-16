import { DISTRIBUTION_CATEGORIES } from '../utils/chartDistribution.js';
import { ShieldIcon, StatusCategoryIcon } from './StatusIcons.jsx';

export function AnalysisSummary({
  viewModel,
  activeProjectTitle = null,
  activeCategoryFilter = null,
  onSelectCategoryFilter = null,
  onOpenSectionKey = null,
  onEditRequest = null,
  onNewAnalysis = null,
  onOpenProjects = null,
}) {
  if (!viewModel) {
    return null;
  }

  const {
    projectTypeLabel,
    projectNeedsReview,
    validationValid,
    analysisMeta,
    counts,
  } = viewModel;

  const isGeminiSource = analysisMeta?.source === 'gemini';
  const provenanceLabel = isGeminiSource
    ? analysisMeta.model
      ? `AI-Assisted (${analysisMeta.model} + Firewall)`
      : 'AI-Assisted (Gemini + Firewall)'
    : 'Local Deterministic Fallback';

  const cardCountByKey = {
    confirmed: counts.confirmed ?? 0,
    unclear: counts.unclear ?? 0,
    missing: counts.missing ?? 0,
    excluded: counts.rejected ?? 0,
    superseded: counts.superseded ?? 0,
  };

  const totalRequirements =
    (counts.confirmed ?? 0) +
    (counts.unclear ?? 0) +
    (counts.missing ?? 0) +
    (counts.rejected ?? 0) +
    (counts.superseded ?? 0) +
    (counts.deferred ?? 0) +
    (counts.needsReview ?? 0);

  const overviewBarSegments = [
    { key: 'confirmed', label: 'Confirmed', count: counts.confirmed ?? 0, color: '#10B981' },
    { key: 'unclear', label: 'Unclear', count: counts.unclear ?? 0, color: '#F59E0B' },
    { key: 'missing', label: 'Missing', count: counts.missing ?? 0, color: '#3B82F6' },
    { key: 'excluded', label: 'Excluded', count: counts.rejected ?? 0, color: '#EF4444' },
    { key: 'superseded', label: 'Superseded', count: counts.superseded ?? 0, color: '#8B5CF6' },
    { key: 'deferred', label: 'Deferred', count: counts.deferred ?? 0, color: '#06B6D4' },
    { key: 'needsReview', label: 'Needs Review', count: counts.needsReview ?? 0, color: '#E11D48' },
  ].filter((seg) => seg.count > 0);

  return (
    <section aria-labelledby="analysis-summary-heading" className="space-y-5">
      {/* Completion Header */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5 sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25">
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M5.5 10.5l3 3 6-6.5"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                id="analysis-summary-heading"
                className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
              >
                Analysis Complete!
              </h1>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  projectNeedsReview
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-indigo-200/80 bg-white/90 text-indigo-700'
                }`}
              >
                {projectTypeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {activeProjectTitle ? (
                <>
                  <span className="font-semibold text-slate-800">{activeProjectTitle}</span>
                  {' · '}
                </>
              ) : null}
              <span>{totalRequirements} total extracted requirements across 7 verdict states.</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          {onNewAnalysis ? (
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 sm:w-auto sm:min-h-[40px]"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M10 4.5v11M4.5 10h11"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </svg>
              <span>Start New Analysis</span>
            </button>
          ) : null}

          {onOpenProjects ? (
            <button
              type="button"
              onClick={onOpenProjects}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:border-indigo-200 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-[40px]"
            >
              My Projects
            </button>
          ) : null}

          {onEditRequest ? (
            <button
              type="button"
              onClick={onEditRequest}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:border-indigo-200 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-[40px]"
            >
              Edit Request
            </button>
          ) : null}

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs ${
              isGeminiSource
                ? 'border-emerald-200/80 bg-white text-slate-700'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isGeminiSource ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            <span>{provenanceLabel}</span>
            {validationValid ? (
              <span
                className="inline-flex items-center text-emerald-600"
                title="All confirmed items verified by Assumption Firewall"
              >
                <ShieldIcon className="h-3.5 w-3.5" />
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Explicit Fallback Notice when deterministic fallback runs */}
      {!isGeminiSource && analysisMeta?.fallbackReason ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900"
        >
          <span className="font-semibold">Local Deterministic Fallback active:</span>{' '}
          {analysisMeta.fallbackReason}
        </div>
      ) : null}

      {/* Visual Project Overview Bar (all 7 verdict states, strictly real counts) */}
      {totalRequirements > 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 shadow-xs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Visual Requirement Breakdown ({totalRequirements} total)
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
              {overviewBarSegments.map((seg) => (
                <span key={seg.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span>
                    {seg.label}: <strong className="text-slate-900">{seg.count}</strong>
                  </span>
                </span>
              ))}
            </div>
          </div>
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={`Requirement breakdown across ${totalRequirements} items`}
          >
            {overviewBarSegments.map((seg) => (
              <div
                key={seg.key}
                style={{
                  width: `${(seg.count / totalRequirements) * 100}%`,
                  backgroundColor: seg.color,
                }}
                title={`${seg.label}: ${seg.count}`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {/* Five Status Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {DISTRIBUTION_CATEGORIES.map((category) => {
          const value = cardCountByKey[category.key] ?? 0;
          const isSelected = activeCategoryFilter === category.key;

          return (
            <button
              key={category.key}
              type="button"
              onClick={() =>
                onSelectCategoryFilter
                  ? onSelectCategoryFilter(isSelected ? null : category.key)
                  : null
              }
              aria-pressed={isSelected}
              className={`group flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                category.cardBgClass
              } ${
                isSelected
                  ? `ring-2 ${category.ringClass} -translate-y-0.5 shadow-sm`
                  : 'hover:-translate-y-0.5 hover:shadow-sm'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-xs ${category.iconBgClass}`}
                >
                  <StatusCategoryIcon categoryKey={category.key} className="h-4 w-4" />
                </span>
                <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {value}
                </span>
              </div>

              <div className="mt-3">
                <p className="text-sm font-semibold text-slate-900">
                  {category.cardTitle}
                </p>
                <p className={`text-[11px] font-medium ${category.textAccentClass}`}>
                  {category.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Preserved Secondary Signal Strip (only surfaced when Needs Review, Deferred, or Blocked AI items exist) */}
      {(counts.needsReview > 0 ||
        counts.deferred > 0 ||
        analysisMeta?.rejectedAiCount > 0) ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {counts.needsReview > 0 ? (
            <button
              type="button"
              onClick={() => onOpenSectionKey?.('needsReview')}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-semibold text-rose-700 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <StatusCategoryIcon categoryKey="needsReview" className="h-3.5 w-3.5" />
              <span>
                {counts.needsReview} Needs Human Review
              </span>
            </button>
          ) : null}

          {counts.deferred > 0 ? (
            <button
              type="button"
              onClick={() => onOpenSectionKey?.('deferred')}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 font-semibold text-cyan-800 transition hover:bg-cyan-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <StatusCategoryIcon categoryKey="deferred" className="h-3.5 w-3.5" />
              <span>{counts.deferred} Deferred / Future Phase</span>
            </button>
          ) : null}

          {analysisMeta?.rejectedAiCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-800">
              {analysisMeta.rejectedAiCount} Ungrounded AI candidate blocked by Firewall
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
