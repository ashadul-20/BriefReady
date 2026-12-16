import { useState } from 'react';
import {
  formatConfirmedScopeText,
  formatFullBriefText,
  formatQuestionsText,
  formatUnresolvedChecklistText,
  getBriefDisplaySections,
} from '../utils/briefAdapter.js';
import { BriefSection } from './BriefSection.jsx';
import { EvidenceViewer } from './EvidenceViewer.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function BriefEditor({
  brief,
  questions,
  rawRequest = '',
  conversationMeta = null,
  onEditItem,
  onResetItem,
  onCopy,
  copyFeedback,
  onShareForReview = null,
  isCreatingReview = false,
  onBackToDashboard = null,
}) {
  const [showEmptySections, setShowEmptySections] = useState(false);
  const [selectedOverviewEvidence, setSelectedOverviewEvidence] = useState(null);

  if (!brief) {
    return null;
  }

  const displaySections = getBriefDisplaySections(brief);
  const populatedSections = displaySections.filter((s) => s.items.length > 0);
  const emptyCount = displaySections.length - populatedSections.length;
  const visibleSections = showEmptySections ? displaySections : populatedSections;
  const unresolvedText = formatUnresolvedChecklistText(brief);

  const rawProjectEvidence =
    brief.projectTypeStatus === 'confirmed' && Array.isArray(brief.projectTypeEvidence)
      ? brief.projectTypeEvidence
      : [];

  const seenEvidenceSpans = new Set();
  const verifiedProjectEvidence = rawProjectEvidence.filter((ev) => {
    const spanKey = `${ev.start}-${ev.end}`;
    if (seenEvidenceSpans.has(spanKey)) {
      return false;
    }
    seenEvidenceSpans.add(spanKey);
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold tracking-tight text-slate-900">
                {brief.title}
              </h3>
              <StatusBadge variant="neutral" label="Draft · Evidence-Linked" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Only firewall-verified requirements appear in confirmed scope. Manual edits never alter original client evidence or status.
            </p>
          </div>
          {onBackToDashboard ? (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
            >
              &larr; Overview Dashboard
            </button>
          ) : null}
        </div>

        <div className="mt-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Project Overview
            </h4>
            {verifiedProjectEvidence.length > 0 ? (
              <StatusBadge variant="confirmed" label="Classification Verified" />
            ) : null}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-slate-800">
            {brief.overview}
          </p>

          {verifiedProjectEvidence.length > 0 ? (
            <div className="mt-2.5 space-y-1.5 border-t border-slate-200/80 pt-2.5">
              {verifiedProjectEvidence.map((ev, idx) => {
                const isSelected =
                  selectedOverviewEvidence?.start === ev.start &&
                  selectedOverviewEvidence?.end === ev.end;
                return (
                  <div
                    key={`${ev.start}-${ev.end}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-mono text-[11px] text-slate-700">
                      Classification evidence: &ldquo;{ev.evidence}&rdquo; (chars {ev.start}–{ev.end})
                    </span>
                    {rawRequest ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedOverviewEvidence(
                            isSelected
                              ? null
                              : {
                                  id: 'project-classification',
                                  start: ev.start,
                                  end: ev.end,
                                }
                          )
                        }
                        className="min-h-[44px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-2.5 sm:py-1"
                      >
                        {isSelected ? 'Hide evidence' : 'Inspect evidence'}
                      </button>
                    ) : null}
                  </div>
                );
              })}

              {selectedOverviewEvidence && rawRequest ? (
                <div className="mt-2">
                  <EvidenceViewer
                    rawRequest={rawRequest}
                    selectedFinding={selectedOverviewEvidence}
                    conversationMeta={conversationMeta}
                    onClearSelection={() => setSelectedOverviewEvidence(null)}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {onShareForReview ? (
            <button
              type="button"
              disabled={isCreatingReview}
              onClick={onShareForReview}
              className="min-h-[44px] rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 shadow-2xs transition hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
            >
              {isCreatingReview ? 'Creating Review Link...' : 'Share for Client Review'}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onCopy('full_brief', formatFullBriefText(brief))}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            Copy Full Brief
          </button>
          <button
            type="button"
            onClick={() => onCopy('confirmed_scope', formatConfirmedScopeText(brief))}
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            Copy Confirmed Scope
          </button>
          <button
            type="button"
            disabled={!unresolvedText}
            onClick={() => onCopy('unresolved_checklist', unresolvedText)}
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
          >
            Copy Unresolved Checklist
          </button>
          <button
            type="button"
            disabled={!questions || questions.length === 0}
            onClick={() => onCopy('questions_from_brief', formatQuestionsText(questions))}
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
          >
            Copy Questions
          </button>

          {emptyCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowEmptySections((prev) => !prev)}
              className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
            >
              {showEmptySections
                ? `Hide ${emptyCount} empty ${emptyCount === 1 ? 'section' : 'sections'}`
                : `Show ${emptyCount} empty ${emptyCount === 1 ? 'section' : 'sections'}`}
            </button>
          ) : null}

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

      <div className="grid grid-cols-1 gap-4 min-[960px]:grid-cols-2">
        {visibleSections.map((section) => (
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
