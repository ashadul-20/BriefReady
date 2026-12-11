import { ArrowRightIcon } from './StatusIcons.jsx';

const PRIORITY_STYLES = {
  high: {
    label: 'High Impact',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
  },
  medium: {
    label: 'Medium Impact',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200/80',
  },
  low: {
    label: 'Low Impact',
    pillClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function ClarificationQuestionsWidget({
  questions = [],
  onViewAll,
  onSelectQuestion,
}) {
  const topQuestions = questions.slice(0, 3);

  return (
    <section
      aria-labelledby="clarification-widget-heading"
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-xs">
            ?
          </span>
          <h2
            id="clarification-widget-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Clarification Questions
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <span>View All</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {topQuestions.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-4 text-xs text-slate-500">
          No open client clarification questions generated for this request.
        </div>
      ) : (
        <div className="mt-3.5 divide-y divide-slate-100">
          {topQuestions.map((q, idx) => {
            const pStyle = PRIORITY_STYLES[q.priority] ?? PRIORITY_STYLES.medium;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => (onSelectQuestion ? onSelectQuestion(q) : onViewAll?.())}
                className="group flex w-full items-center justify-between gap-3 py-3 text-left transition first:pt-1 last:pb-1 hover:bg-slate-50/80 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-lg px-1.5 -mx-1.5"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-xs font-semibold text-slate-400 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="line-clamp-2 text-xs font-medium leading-relaxed text-slate-800 group-hover:text-slate-950">
                    {q.question}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${pStyle.pillClass}`}
                  >
                    {pStyle.label}
                  </span>
                  <svg
                    className="h-3.5 w-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M7.5 5l5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
