import { useState } from 'react';
import { copyToClipboard } from '../utils/clipboard.js';

export function ShareReviewModal({ reviewSession, onClose }) {
  const [copiedField, setCopiedField] = useState(null);

  if (!reviewSession) {
    return null;
  }

  const expiryFormatted = reviewSession.expiresAt
    ? new Date(reviewSession.expiresAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '30 days from creation';

  async function handleCopyField(field, text) {
    const res = await copyToClipboard(text);
    setCopiedField(res.ok ? field : `${field}_error`);
    setTimeout(() => setCopiedField(null), 2800);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-review-modal-title"
    >
      <button
        type="button"
        aria-label="Close share dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
      />

      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              Review Link Created
            </span>
            <h2
              id="share-review-modal-title"
              className="mt-1.5 text-base font-bold text-slate-900"
            >
              Share Project Brief for Client Review
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {reviewSession.projectTitle} · Expires {expiryFormatted}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Public Client Review Link */}
          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                1. Public Client Review Link
              </span>
              <button
                type="button"
                onClick={() => handleCopyField('shareUrl', reviewSession.shareUrl)}
                className="min-h-[36px] rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {copiedField === 'shareUrl' ? 'Copied Link!' : 'Copy Client Review Link'}
              </button>
            </div>
            <p className="mt-2 break-all rounded-lg border border-indigo-100 bg-white p-2.5 font-mono text-[11px] text-slate-700">
              {reviewSession.shareUrl}
            </p>
            <p className="mt-2 text-[11px] text-slate-600">
              Send this link to your client. Anyone possessing this public share link can view the sanitized Project Brief and submit feedback without creating an account (link-based access, not identity verification).
            </p>
          </div>

          {/* Private Owner Key */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-950">
                2. Private Owner Key (Keep Secret)
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyField('ownerToken', reviewSession.privateOwnerToken)
                }
                className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/60 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {copiedField === 'ownerToken' ? 'Copied Owner Key!' : 'Copy Private Owner Key'}
              </button>
            </div>
            <p className="mt-2 break-all rounded-lg border border-amber-200/80 bg-white p-2.5 font-mono text-[11px] text-slate-700">
              {reviewSession.privateOwnerToken}
            </p>
            <p className="mt-2 text-[11px] font-medium text-amber-900">
              Warning: Do not share your Private Owner Key with the client. It is saved in this browser&apos;s workspace so you can retrieve feedback, and you can use it to recover owner access on another device.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <strong>Privacy check:</strong> Only your sanitized Project Brief sections were shared. Original client messages, developer/team notes, and internal analysis metadata remain private.
          </div>
        </div>
      </div>
    </div>
  );
}
