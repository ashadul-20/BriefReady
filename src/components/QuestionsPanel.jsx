import { formatQuestionsText } from '../utils/briefAdapter.js';
import { EmptyState } from './EmptyState.jsx';
import { QuestionCard } from './QuestionCard.jsx';

export function QuestionsPanel({ questions, onCopy, copyFeedback }) {
  return (
    <section aria-labelledby="questions-panel-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div>
          <h3
            id="questions-panel-heading"
            className="text-base font-semibold text-slate-900"
          >
            Prioritised Client Questions
          </h3>
          <p className="text-xs text-slate-500">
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

          <button
            type="button"
            disabled={questions.length === 0}
            onClick={() => onCopy('questions', formatQuestionsText(questions))}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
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
