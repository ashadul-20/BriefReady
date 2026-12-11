import { formatQuestionsText } from '../utils/briefAdapter.js';
import { EmptyState } from './EmptyState.jsx';
import { QuestionCard } from './QuestionCard.jsx';

export function QuestionsPanel({ questions, onCopy, copyFeedback, onBackToDashboard = null }) {
  return (
    <section aria-labelledby="questions-panel-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
              ?
            </span>
            <h2
              id="questions-panel-heading"
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              Prioritised Client Questions
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Ordered deterministically by impact score so the highest-risk unknowns are resolved first.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {copyFeedback?.target === 'questions' ? (
            <span
              role="status"
              className={`text-xs font-medium ${
                copyFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {copyFeedback.message}
            </span>
          ) : null}

          {onBackToDashboard ? (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
            >
              &larr; Overview Dashboard
            </button>
          ) : null}

          <button
            type="button"
            disabled={questions.length === 0}
            onClick={() => onCopy('questions', formatQuestionsText(questions))}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
          >
            Copy Questions
          </button>
        </div>
      </div>

      {questions.length === 0 ? (
        <EmptyState
          title="No open client questions"
          description="All detected details for this request are either confirmed, explicitly excluded, or routed to Needs Human Review."
        />
      ) : (
        <div className="space-y-3">
          {questions.map((question, index) => (
            <QuestionCard key={question.id} question={question} index={index} />
          ))}
        </div>
      )}
    </section>
  );
}
