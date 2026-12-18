import { useEffect, useRef, useState } from 'react';
import { MAX_FEEDBACK_COMMENT_LENGTH } from '../utils/reviewSnapshot.js';
import {
  buildFeedbackActionSignature,
  fetchSharedReview,
  isAlreadyApprovedUnchanged,
  submitClientFeedback,
} from '../utils/reviewClient.js';
import { BrandLogoIcon } from './StatusIcons.jsx';

const DECISION_BADGE = {
  approved: {
    label: 'Approved',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  changes_requested: {
    label: 'Changes Requested',
    classes: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  awaiting: {
    label: 'Awaiting Your Review',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

export function ClientReviewPage({ reviewId, publicToken }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [review, setReview] = useState(null);
  const [latestDecisions, setLatestDecisions] = useState({});

  const [draftComments, setDraftComments] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [itemFeedbackStatus, setItemFeedbackStatus] = useState({});

  const inFlightRequirementsRef = useRef(new Set());
  const pendingIdempotencyRef = useRef(new Map());

  useEffect(() => {
    let active = true;

    async function load() {
      if (!reviewId || !publicToken) {
        setLoadError({
          code: 'INVALID_LINK',
          message:
            'This review link is missing its required access token. Please ask the project owner for the complete share link.',
        });
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchSharedReview(reviewId, publicToken);
        if (!active) return;
        setReview(data.review);
        setLatestDecisions(data.latestDecisions ?? {});
      } catch (err) {
        if (!active) return;
        setLoadError({
          code: err?.code || 'LOAD_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to load this Project Brief.',
        });
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [reviewId, publicToken]);

  async function handleSubmitDecision(requirementId, decision) {
    if (inFlightRequirementsRef.current.has(requirementId)) {
      return;
    }

    const comment = String(draftComments[requirementId] ?? '').trim();
    if (
      decision === 'approved' &&
      isAlreadyApprovedUnchanged(latestDecisions, requirementId, comment)
    ) {
      return;
    }

    if (decision === 'changes_requested' && comment.length < 3) {
      setItemFeedbackStatus((prev) => ({
        ...prev,
        [requirementId]: {
          ok: false,
          message: 'Please enter a brief comment explaining the requested changes.',
        },
      }));
      return;
    }

    if (comment.length > MAX_FEEDBACK_COMMENT_LENGTH) {
      setItemFeedbackStatus((prev) => ({
        ...prev,
        [requirementId]: {
          ok: false,
          message: `Comment must be ${MAX_FEEDBACK_COMMENT_LENGTH} characters or fewer.`,
        },
      }));
      return;
    }

    inFlightRequirementsRef.current.add(requirementId);
    setSubmittingId(requirementId);
    setItemFeedbackStatus((prev) => ({ ...prev, [requirementId]: null }));

    const actionSignature = buildFeedbackActionSignature(
      requirementId,
      decision,
      comment
    );
    const existingPending = pendingIdempotencyRef.current.get(requirementId);
    const idempotencyKey =
      existingPending && existingPending.signature === actionSignature
        ? existingPending.key
        : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    pendingIdempotencyRef.current.set(requirementId, {
      signature: actionSignature,
      key: idempotencyKey,
    });

    try {
      const result = await submitClientFeedback(reviewId, publicToken, {
        requirementId,
        decision,
        comment,
        idempotencyKey,
      });

      pendingIdempotencyRef.current.delete(requirementId);
      setLatestDecisions(result.latestDecisions ?? {});
      setItemFeedbackStatus((prev) => ({
        ...prev,
        [requirementId]: {
          ok: true,
          message:
            decision === 'approved'
              ? 'Approval recorded.'
              : 'Change request submitted.',
        },
      }));
    } catch (err) {
      setItemFeedbackStatus((prev) => ({
        ...prev,
        [requirementId]: {
          ok: false,
          message:
            err instanceof Error
              ? `${err.message} You can safely retry.`
              : 'Unable to save feedback right now. You can safely retry.',
        },
      }));
    } finally {
      inFlightRequirementsRef.current.delete(requirementId);
      setSubmittingId(null);
    }
  }

  const snapshot = review?.sanitizedBriefSnapshot;
  const sections = Array.isArray(snapshot?.sections) ? snapshot.sections : [];
  const allItems = sections.flatMap((s) => s.items ?? []);
  const approvedCount = allItems.filter(
    (item) => latestDecisions[item.id]?.decision === 'approved'
  ).length;
  const changesCount = allItems.filter(
    (item) => latestDecisions[item.id]?.decision === 'changes_requested'
  ).length;
  const awaitingCount = Math.max(0, allItems.length - approvedCount - changesCount);

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-[#F7F6FC] via-[#FBFAFE] to-[#F3F1FA] text-slate-900">
      {/* Top Branding Bar */}
      <header className="border-b border-indigo-200/60 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <BrandLogoIcon className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight">
                BriefReady
              </span>
              <span className="block text-[11px] text-slate-300">
                Client Project Brief Review
              </span>
            </div>
          </div>

          <a
            href="/"
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
          >
            Open BriefReady Studio
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div
            role="status"
            className="rounded-2xl border border-indigo-200/80 bg-white p-8 text-center shadow-sm"
          >
            <p className="text-sm font-semibold text-slate-800">
              Loading Project Brief for review...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Verifying link access and fetching the latest brief snapshot.
            </p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
              {loadError.code === 'REVIEW_EXPIRED' ? 'Link Expired' : 'Unable to Open Review'}
            </span>
            <h1 className="mt-2 text-lg font-bold text-slate-900">
              {loadError.code === 'REVIEW_EXPIRED'
                ? 'This client review link has expired'
                : 'This review link is invalid or unavailable'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">{loadError.message}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Project Brief Header Card */}
            <section className="rounded-2xl border border-indigo-200/75 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    Awaiting Client Review
                  </span>
                  <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
                    {review.projectTitle}
                  </h1>
                  {snapshot?.overview ? (
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {snapshot.overview}
                    </p>
                  ) : null}
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                  <div>
                    Expires{' '}
                    <strong>
                      {new Date(review.expiresAt).toLocaleDateString()}
                    </strong>
                  </div>
                </div>
              </div>

              <p className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-xs text-slate-600">
                Review each requirement below and choose <strong>Approve</strong> or{' '}
                <strong>Request Changes</strong>. Anyone with this share link can view the brief and submit feedback without registering; your latest decision and feedback history are saved for the project team.
              </p>

              {/* Progress Summary Strip */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Items
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900">
                    {allItems.length}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                    Approved
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-900">
                    {approvedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                    Changes Requested
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-amber-950">
                    {changesCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Awaiting Review
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-slate-800">
                    {awaitingCount}
                  </div>
                </div>
              </div>
            </section>

            {/* Sections & Reviewable Requirements */}
            {sections.map((section) => (
              <section
                key={section.id}
                className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-xs sm:p-6"
              >
                <h2 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-900">
                  {section.title}
                </h2>

                <div className="mt-4 space-y-4">
                  {section.items.map((item) => {
                    const latest = latestDecisions[item.id] ?? null;
                    const badge =
                      DECISION_BADGE[latest?.decision] ?? DECISION_BADGE.awaiting;
                    const isSubmitting = submittingId === item.id;
                    const currentComment = String(draftComments[item.id] ?? '').trim();
                    const isAlreadyApproved = isAlreadyApprovedUnchanged(
                      latestDecisions,
                      item.id,
                      currentComment
                    );
                    const statusMsg = itemFeedbackStatus[item.id];

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="text-sm font-medium leading-relaxed text-slate-900">
                            {item.text}
                          </p>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {latest ? (
                          <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-600">
                            <span className="font-semibold text-slate-800">
                              Latest submitted ({new Date(latest.createdAt).toLocaleString()}):
                            </span>{' '}
                            {latest.comment ? (
                              <span>&ldquo;{latest.comment}&rdquo;</span>
                            ) : (
                              <span>Approved without additional comment.</span>
                            )}
                          </div>
                        ) : null}

                        <div className="mt-3 space-y-2.5">
                          <label
                            htmlFor={`comment-${item.id}`}
                            className="sr-only"
                          >
                            Comment for {item.text}
                          </label>
                          <textarea
                            id={`comment-${item.id}`}
                            value={draftComments[item.id] ?? ''}
                            disabled={isSubmitting}
                            onChange={(e) =>
                              setDraftComments((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional comment (required when requesting changes)..."
                            rows={2}
                            maxLength={MAX_FEEDBACK_COMMENT_LENGTH}
                            className="w-full resize-y rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isSubmitting || isAlreadyApproved}
                                onClick={() =>
                                  handleSubmitDecision(item.id, 'approved')
                                }
                                className="min-h-[38px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isSubmitting
                                  ? 'Submitting...'
                                  : isAlreadyApproved
                                    ? 'Approved'
                                    : 'Approve'}
                              </button>
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() =>
                                  handleSubmitDecision(item.id, 'changes_requested')
                                }
                                className="min-h-[38px] rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {isSubmitting ? 'Submitting...' : 'Request Changes'}
                              </button>
                            </div>

                            {statusMsg ? (
                              <span
                                role="status"
                                className={`text-xs font-medium ${
                                  statusMsg.ok
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                                }`}
                              >
                                {statusMsg.message}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
