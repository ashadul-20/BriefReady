import { StatusBadge } from './StatusBadge.jsx';

export function QuestionCard({ question, index }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-slate-300">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700 tabular-nums">
            {index + 1}
          </span>
          <StatusBadge variant={question.priority} />
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 tabular-nums">
            Impact {question.impactScore}
          </span>
        </div>

        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {question.impactCategory.replace(/_/g, ' ')}
        </span>
      </div>

      <h3 className="mt-3 text-sm font-semibold leading-snug text-slate-900">
        {question.question}
      </h3>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        <span className="font-semibold text-slate-700">Why this matters: </span>
        {question.reason}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
        <span>Source:</span>
        {question.sourceFindingIds.map((id) => (
          <code
            key={id}
            className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
          >
            {id}
          </code>
        ))}
      </div>
    </article>
  );
}
