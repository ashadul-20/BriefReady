import { formatRequirementFieldLabel } from '../utils/briefAdapter.js';
import { ArrowRightIcon } from './StatusIcons.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function RequirementCard({
  finding,
  index = 0,
  badgeVariant,
  relatedQuestion = null,
  selectedEvidence = null,
  onSelectEvidence = null,
}) {
  const title = finding.value ?? formatRequirementFieldLabel(finding.field);

  const references =
    Array.isArray(finding.evidenceReferences) && finding.evidenceReferences.length > 0
      ? finding.evidenceReferences
      : typeof finding.evidence === 'string' &&
          Number.isInteger(finding.start) &&
          Number.isInteger(finding.end)
        ? [
            {
              evidence: finding.evidence,
              start: finding.start,
              end: finding.end,
              clauseId: finding.clauseId,
            },
          ]
        : [];

  const isCardSelected = selectedEvidence?.id === finding.id;
  const hasMultipleRefs = references.length > 1;
  const isMissing = finding.status === 'missing';

  return (
    <article
      className={`rounded-xl border bg-white p-3.5 transition ${
        isCardSelected
          ? 'border-indigo-400 ring-2 ring-indigo-500/20 shadow-xs'
          : 'border-slate-200/90 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 w-4 shrink-0 text-xs font-semibold text-slate-400 tabular-nums">
            {index + 1}.
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-sm font-semibold text-slate-900 break-words">
                {title}
              </h4>
              {finding.status !== 'superseded' &&
              finding.disposition !== 'superseded' &&
              finding.status !== 'excluded' &&
              finding.disposition !== 'explicitly_rejected' &&
              (finding.allowed === false || finding.permissionEffect === 'restricted') ? (
                <StatusBadge variant="restricted" />
              ) : null}
              {finding.actor ? (
                <StatusBadge variant="neutral" label={`Role: ${finding.actor}`} />
              ) : null}
              {finding.conflictId ? (
                <StatusBadge variant="needs_review" label={`Conflict: ${finding.conflictId}`} />
              ) : null}
            </div>

            {finding.reason ? (
              <p className="text-xs leading-relaxed text-slate-600">{finding.reason}</p>
            ) : null}

            {isMissing && relatedQuestion ? (
              <p className="text-xs leading-relaxed text-blue-700">
                <span className="font-semibold">Suggested question: </span>
                {relatedQuestion.question}
              </p>
            ) : null}

            {references.length > 0 ? (
              <div className="space-y-1 pt-0.5">
                {references.map((ref) => {
                  const isRefSelected =
                    isCardSelected &&
                    selectedEvidence?.start === ref.start &&
                    selectedEvidence?.end === ref.end;
                  return (
                    <div
                      key={`${ref.start}-${ref.end}`}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <blockquote className="text-xs italic text-slate-500 break-words">
                        &ldquo;{ref.evidence}&rdquo;
                      </blockquote>
                      {hasMultipleRefs && onSelectEvidence ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectEvidence({
                              ...finding,
                              evidence: ref.evidence,
                              start: ref.start,
                              end: ref.end,
                              clauseId: ref.clauseId,
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                            isRefSelected
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700'
                          }`}
                        >
                          <span>{isRefSelected ? 'Viewing' : 'Inspect Evidence'}</span>
                          <ArrowRightIcon className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs italic text-slate-400">
                No client evidence present (not mentioned in request).
              </p>
            )}

            {finding.disposition === 'superseded' &&
            (finding.replacementValue || finding.replacementEvidence) ? (
              <p className="pt-0.5 text-xs text-violet-700">
                <span className="font-semibold">Replaced by: </span>
                {finding.replacementValue ?? 'Updated decision'}
                {finding.replacementEvidence ? (
                  <> (&ldquo;{finding.replacementEvidence}&rdquo;)</>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 pl-6 sm:pl-0">
          <StatusBadge variant={badgeVariant ?? finding.status} />
          {!hasMultipleRefs && references.length === 1 && onSelectEvidence ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectEvidence(finding);
              }}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                isCardSelected
                  ? 'bg-indigo-50 text-indigo-800'
                  : 'text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700'
              }`}
            >
              <span>{isCardSelected ? 'Viewing' : 'Inspect Evidence'}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
