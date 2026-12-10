import { StatusBadge } from './StatusBadge.jsx';

export function RequirementCard({
  finding,
  badgeVariant,
  isSelected = false,
  onSelectEvidence = null,
}) {
  const title =
    finding.value ??
    finding.field
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const hasOffsets =
    typeof finding.evidence === 'string' &&
    Number.isInteger(finding.start) &&
    Number.isInteger(finding.end);

  return (
    <article
      className={`rounded-lg border bg-white p-3.5 transition ${
        isSelected
          ? 'border-indigo-400 ring-2 ring-indigo-500/20'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-slate-900 break-words">
              {title}
            </h4>
            <StatusBadge variant={badgeVariant ?? finding.status} />
            {finding.conflictId ? (
              <StatusBadge variant="needs_review" label={`Conflict: ${finding.conflictId}`} />
            ) : null}
          </div>
          <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {finding.category.replace(/_/g, ' ')} · {finding.id}
          </p>
        </div>

        {hasOffsets && onSelectEvidence ? (
          <button
            type="button"
            onClick={() => onSelectEvidence(finding)}
            className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {isSelected ? 'Highlighted' : 'Inspect evidence'}
          </button>
        ) : null}
      </div>

      {finding.evidence ? (
        <div className="mt-2.5 rounded-md border-l-2 border-indigo-400 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Client Evidence
          </p>
          <blockquote className="mt-0.5 font-mono text-xs text-slate-800 break-words">
            &ldquo;{finding.evidence}&rdquo;
          </blockquote>
        </div>
      ) : (
        <div className="mt-2.5 rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-500">
          No client evidence present (detected as missing context).
        </div>
      )}

      {finding.reason ? (
        <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
          <span className="font-medium text-slate-700">Analysis note: </span>
          {finding.reason}
        </p>
      ) : null}
    </article>
  );
}
