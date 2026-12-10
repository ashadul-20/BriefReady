import {
  formatConfirmedScopeText,
  formatFullBriefText,
  formatQuestionsText,
  formatUnresolvedChecklistText,
  getBriefDisplaySections,
} from '../utils/briefAdapter.js';
import { BriefSection } from './BriefSection.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function BriefEditor({
  brief,
  questions,
  onEditItem,
  onResetItem,
  onCopy,
  copyFeedback,
}) {
  if (!brief) {
    return null;
  }

  const displaySections = getBriefDisplaySections(brief);
  const unresolvedText = formatUnresolvedChecklistText(brief);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                {brief.title}
              </h3>
              <StatusBadge variant="neutral" label="Draft · Evidence-Linked" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Only firewall-verified requirements appear in confirmed scope. Manual edits never alter original client evidence or status.
            </p>
          </div>
        </div>

        <div className="mt-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Project Overview
          </h4>
          <p className="mt-1 text-sm leading-relaxed text-slate-800">
            {brief.overview}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCopy('full_brief', formatFullBriefText(brief))}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Copy Full Brief
          </button>
          <button
            type="button"
            onClick={() => onCopy('confirmed_scope', formatConfirmedScopeText(brief))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Copy Confirmed Scope
          </button>
          <button
            type="button"
            disabled={!unresolvedText}
            onClick={() => onCopy('unresolved_checklist', unresolvedText)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Copy Unresolved Checklist
          </button>
          <button
            type="button"
            disabled={!questions || questions.length === 0}
            onClick={() => onCopy('questions_from_brief', formatQuestionsText(questions))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Copy Questions
          </button>

          {copyFeedback && copyFeedback.target !== 'questions' ? (
            <span
              role="status"
              className={`ml-1 text-xs font-medium ${
                copyFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {copyFeedback.message}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {displaySections.map((section) => (
          <BriefSection
            key={section.id}
            section={section}
            onSaveEdit={onEditItem}
            onResetEdit={onResetItem}
          />
        ))}
      </div>
    </div>
  );
}
