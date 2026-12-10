import { StatusBadge } from './StatusBadge.jsx';

export function AnalysisSummary({ viewModel }) {
  if (!viewModel) {
    return null;
  }

  const { projectTypeLabel, projectNeedsReview, validationValid, counts } = viewModel;

  const metrics = [
    { label: 'Total Findings', value: counts.total, tone: 'text-slate-900' },
    { label: 'Confirmed', value: counts.confirmed, tone: 'text-emerald-700' },
    { label: 'Unclear', value: counts.unclear, tone: 'text-amber-700' },
    { label: 'Missing', value: counts.missing, tone: 'text-orange-700' },
    { label: 'Needs Review', value: counts.needsReview, tone: 'text-rose-700' },
    { label: 'Excluded', value: counts.rejected, tone: 'text-slate-600' },
  ];

  return (
    <section
      aria-labelledby="analysis-summary-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Detected Project Type
          </p>
          <h2
            id="analysis-summary-heading"
            className="mt-0.5 text-lg font-semibold text-slate-900"
          >
            {projectTypeLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant={validationValid ? 'confirmed' : 'needs_review'}
            label={validationValid ? 'Evidence Validated' : 'Validation Warning'}
          />
          {projectNeedsReview ? (
            <StatusBadge variant="needs_review" label="Project Type Needs Review" />
          ) : null}
        </div>
      </div>

      <dl className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5"
          >
            <dt className="text-[11px] font-medium text-slate-500">{metric.label}</dt>
            <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${metric.tone}`}>
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
