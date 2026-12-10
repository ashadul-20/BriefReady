import { StatusBadge } from './StatusBadge.jsx';

export function QuestionCard({ question, index }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 tabular-nums">
            {index + 1}
          </span>
          <StatusBadge variant={question.priority} />
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800 tabular-nums">
            Impact {question.impactScore}
          </span>
        </div>

        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
          {question.impactCategory.replace(/_/g, ' ')}
        </span>
      </div>

      <h4 className="mt-3 text-sm font-semibold leading-snug text-slate-900">
        {question.question}
      </h4>

      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        <span className="font-medium text-slate-700">Why this matters: </span>
        {question.reason}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
        <span>Source:</span>
        {question.sourceFindingIds.map((id) => (
          <code
            key={id}
            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
          >
            {id}
          </code>
        ))}
      </div>
    </article>
  );
}
