import { useEffect, useState } from 'react';
import { copyToClipboard } from '../utils/clipboard.js';
import {
  buildPublicReviewUrl,
  fetchOwnerReviewFeedback,
} from '../utils/reviewClient.js';
import { EmptyState } from './EmptyState.jsx';

const OWNER_STATUS_BADGE = {
  approved: {
    label: 'Approved by Client',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  changes_requested: {
    label: 'Changes Requested',
    classes: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  awaiting: {
    label: 'Awaiting Client Review',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

export function DeveloperFeedbackPanel({
  ownerReviews = [],
  selectedReviewId: controlledSelectedReviewId = null,
  onSelectReviewId = null,
  activeProjectId = null,
  onSaveRecoveredReview = null,
  onShareCurrentBrief = null,
  isCreatingReview = false,
  onBackToDashboard = null,
}) {
  const [localSelectedReviewId, setLocalSelectedReviewId] = useState(
    () => ownerReviews[0]?.reviewId ?? ''
  );
  const selectedReviewId =
    controlledSelectedReviewId !== null
      ? controlledSelectedReviewId
      : localSelectedReviewId;
  const setSelectedReviewId = onSelectReviewId ?? setLocalSelectedReviewId;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedbackData, setFeedbackData] = useState(null);
  const [copyMessage, setCopyMessage] = useState(null);

  const [showRecoveryForm, setShowRecoveryForm] = useState(false);
  const [recoveryReviewId, setRecoveryReviewId] = useState('');
  const [recoveryOwnerToken, setRecoveryOwnerToken] = useState('');

  const activeSavedReview =
    ownerReviews.find((r) => r.reviewId === selectedReviewId) ??
    ownerReviews[0] ??
    null;

  async function loadFeedbackForReview(reviewRecord) {
    if (!reviewRecord?.reviewId || !reviewRecord?.privateOwnerToken) {
      setFeedbackData(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await fetchOwnerReviewFeedback(
        reviewRecord.reviewId,
        reviewRecord.privateOwnerToken
      );
      setFeedbackData(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve client feedback.'
      );
      setFeedbackData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedReviewId && ownerReviews.length > 0) {
      setSelectedReviewId(ownerReviews[0].reviewId);
      return;
    }
    if (activeSavedReview) {
      loadFeedbackForReview(activeSavedReview);
    } else {
      setFeedbackData(null);
    }
  }, [activeSavedReview?.reviewId, ownerReviews.length]);

  async function handleCopyShareLink() {
    if (!activeSavedReview?.shareUrl) return;
    const res = await copyToClipboard(activeSavedReview.shareUrl);
    setCopyMessage(res.ok ? 'Client review link copied.' : res.error);
    setTimeout(() => setCopyMessage(null), 2800);
  }

  async function handleRecoverSubmit(event) {
    event.preventDefault();
    const revId = recoveryReviewId.trim();
    const ownerTok = recoveryOwnerToken.trim();
    if (!revId || !ownerTok) {
      setError('Enter both Review ID and Private Owner Key.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await fetchOwnerReviewFeedback(revId, ownerTok);
      const recovered = {
        reviewId: revId,
        projectTitle: data.review?.projectTitle || 'Recovered Review',
        createdAt: data.review?.createdAt || new Date().toISOString(),
        expiresAt: data.review?.expiresAt || '',
        privateOwnerToken: ownerTok,
        shareUrl: buildPublicReviewUrl(revId, ''),
      };
      onSaveRecoveredReview?.(recovered);
      setSelectedReviewId(revId);
      setFeedbackData(data);
      setShowRecoveryForm(false);
      setRecoveryReviewId('');
      setRecoveryOwnerToken('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to recover review with the provided owner key.'
      );
    } finally {
      setLoading(false);
    }
  }

  const snapshotSections = Array.isArray(
    feedbackData?.review?.sanitizedBriefSnapshot?.sections
  )
    ? feedbackData.review.sanitizedBriefSnapshot.sections
    : [];
  const feedbackHistory = Array.isArray(feedbackData?.feedbackHistory)
    ? feedbackData.feedbackHistory
    : [];
  const latestDecisions = feedbackData?.latestDecisions ?? {};
  const summary = feedbackData?.summary ?? null;

  return (
    <section aria-labelledby="developer-feedback-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div>
          <h2
            id="developer-feedback-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Client Review &amp; Feedback
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Track client approvals and change requests using your private owner key. Client feedback never overwrites your confirmed brief automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBackToDashboard ? (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
            >
              &larr; Overview Dashboard
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setShowRecoveryForm((prev) => !prev)}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            {showRecoveryForm ? 'Cancel Recovery' : 'Recover with Owner Key'}
          </button>

          {onShareCurrentBrief ? (
            <button
              type="button"
              disabled={isCreatingReview}
              onClick={onShareCurrentBrief}
              className="min-h-[40px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 sm:min-h-0"
            >
              {isCreatingReview ? 'Creating Link...' : 'Share Current Brief'}
            </button>
          ) : null}
        </div>
      </div>

      {showRecoveryForm ? (
        <form
          onSubmit={handleRecoverSubmit}
          className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Recover Review Access with Private Owner Key
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={recoveryReviewId}
              onChange={(e) => setRecoveryReviewId(e.target.value)}
              placeholder="Review ID (rev_...)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <input
              type="password"
              value={recoveryOwnerToken}
              onChange={(e) => setRecoveryOwnerToken(e.target.value)}
              placeholder="Private Owner Key (br_own_...)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Load Owner Feedback
          </button>
        </form>
      ) : null}

      {ownerReviews.length === 0 && !feedbackData ? (
        <EmptyState
          title="No shared client reviews yet"
          description='Click "Share Current Brief" above or "Share for Client Review" inside the Editable Project Brief tab to generate a client review link.'
        />
      ) : (
        <div className="space-y-4">
          {/* Review Selector + Actions Bar */}
          {ownerReviews.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  htmlFor="owner-review-select"
                  className="text-xs font-semibold text-slate-700"
                >
                  Active Review:
                </label>
                <select
                  id="owner-review-select"
                  value={activeSavedReview?.reviewId ?? ''}
                  onChange={(e) => setSelectedReviewId(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {ownerReviews.map((rev) => {
                    const isSuperseded = rev.versionStatus === 'superseded';
                    const versionLabel = isSuperseded ? 'Superseded' : 'Active';
                    const projectTag =
                      activeProjectId && rev.projectId === activeProjectId
                        ? ' · Current Project'
                        : '';
                    return (
                      <option key={rev.reviewId} value={rev.reviewId}>
                        {rev.projectTitle} — {versionLabel}{projectTag} (
                        {new Date(rev.createdAt).toLocaleString()})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {copyMessage ? (
                  <span role="status" className="text-xs font-medium text-emerald-700">
                    {copyMessage}
                  </span>
                ) : null}

                {activeSavedReview?.shareUrl && activeSavedReview.shareUrl.includes('#token=br_pub_') ? (
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="min-h-[36px] rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                  >
                    Copy Client Review Link
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={loading || !activeSavedReview}
                  onClick={() => loadFeedbackForReview(activeSavedReview)}
                  className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {loading ? 'Refreshing...' : 'Refresh Feedback'}
                </button>
              </div>
            </div>
          ) : null}

          {activeSavedReview ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {feedbackData?.review?.projectTitle || activeSavedReview.projectTitle}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    activeSavedReview.versionStatus === 'superseded'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {activeSavedReview.versionStatus === 'superseded'
                    ? 'Superseded Version'
                    : 'Active Version'}
                </span>
                {feedbackData?.review?.reviewStatus ? (
                  <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    Status: {feedbackData.review.reviewStatus}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span>
                  Created: {new Date(activeSavedReview.createdAt).toLocaleString()}
                </span>
                {activeSavedReview.expiresAt ? (
                  <span>
                    Expires: {new Date(activeSavedReview.expiresAt).toLocaleDateString()}
                  </span>
                ) : null}
                {summary ? (
                  <span className="font-medium text-slate-700">
                    Latest: {summary.approved} Approved · {summary.changesRequested} Changes · {summary.awaitingReview} Awaiting
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          ) : null}

          {summary ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-xs font-semibold text-slate-500">
                  Awaiting Client Review
                </div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  {summary.awaitingReview}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
                <div className="text-xs font-semibold text-emerald-800">
                  Approved by Client
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-950">
                  {summary.approved}
                </div>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
                <div className="text-xs font-semibold text-amber-900">
                  Changes Requested
                </div>
                <div className="mt-1 text-2xl font-bold text-amber-950">
                  {summary.changesRequested}
                </div>
              </div>
            </div>
          ) : null}

          {/* Requirement-by-Requirement Decisions & History */}
          {snapshotSections.map((section) => (
            <div
              key={section.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <h3 className="border-b border-slate-100 pb-2.5 text-sm font-bold text-slate-900">
                {section.title}
              </h3>

              <div className="mt-3.5 space-y-3">
                {section.items.map((item) => {
                  const latest = latestDecisions[item.id] ?? null;
                  const badge =
                    OWNER_STATUS_BADGE[latest?.decision] ?? OWNER_STATUS_BADGE.awaiting;
                  const itemHistory = feedbackHistory.filter(
                    (fb) => fb.requirementId === item.id
                  );

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          {item.text}
                        </p>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {latest?.comment ? (
                        <p className="mt-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Latest comment:
                          </span>{' '}
                          &ldquo;{latest.comment}&rdquo;
                        </p>
                      ) : null}

                      {itemHistory.length > 0 ? (
                        <div className="mt-2.5 border-t border-slate-200/70 pt-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Feedback History ({itemHistory.length})
                          </div>
                          <ul className="mt-1.5 space-y-1">
                            {itemHistory.map((ev) => (
                              <li
                                key={ev.feedbackId}
                                className="text-xs text-slate-600"
                              >
                                <span className="font-semibold text-slate-800">
                                  {ev.decision === 'approved'
                                    ? 'Approved'
                                    : 'Changes Requested'}
                                </span>{' '}
                                · {new Date(ev.createdAt).toLocaleString()}
                                {ev.comment ? ` — "${ev.comment}"` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
