import { StatusBadge } from './StatusBadge.jsx';

export function WorkspaceModal({
  panelId,
  hasAnalysis,
  hasSavedWorkspace = false,
  projectTypeLabel,
  analysisMeta,
  requestLength,
  onClose,
  onOpenActiveWorkspace,
  onResumeSavedWorkspace,
  onNewAnalysis,
  onClearProject,
}) {
  if (!panelId || panelId === 'home') {
    return null;
  }

  const titles = {
    projects: 'My Projects (Browser Workspace)',
    settings: 'Workspace & AI Provenance Settings',
    help: 'Help & Verification Guide',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-heading"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div>
            <h2 id="workspace-modal-heading" className="text-base font-semibold text-slate-900">
              {titles[panelId] ?? 'BriefReady'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {panelId === 'projects'
                ? 'BriefReady stores your current active draft securely in browser localStorage.'
                : panelId === 'settings'
                  ? 'Active processing mode, privacy guarantees, and workspace reset controls.'
                  : 'How BriefReady validates evidence and prevents unverified assumptions.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-[44px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-slate-700">
          {panelId === 'projects' ? (
            hasAnalysis || hasSavedWorkspace ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {projectTypeLabel || 'Saved Project Brief'}
                  </span>
                  <StatusBadge
                    variant={analysisMeta?.source === 'gemini' ? 'ai' : 'fallback'}
                    label={
                      analysisMeta?.source === 'gemini'
                        ? analysisMeta.model
                          ? `AI-Assisted (${analysisMeta.model})`
                          : 'AI-Assisted'
                        : 'Local Deterministic Fallback'
                    }
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  Saved locally in this browser ({requestLength.toLocaleString()} source characters).
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {hasAnalysis ? (
                    <button
                      type="button"
                      onClick={onOpenActiveWorkspace}
                      className="min-h-[44px] rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
                    >
                      Open Active Brief
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onResumeSavedWorkspace?.();
                        onClose();
                      }}
                      className="min-h-[44px] rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
                    >
                      Resume Previous Workspace
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onNewAnalysis();
                      onClose();
                    }}
                    className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
                  >
                    Start New Analysis
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearProject();
                      onClose();
                    }}
                    className="min-h-[44px] rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500 sm:min-h-0"
                  >
                    Clear Saved Project
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600">
                No completed project brief is currently saved in localStorage. Paste a client request on the Home workspace to analyze and save your first brief.
              </div>
            )
          ) : null}

          {panelId === 'settings' ? (
            <div className="space-y-3 text-xs leading-relaxed text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="font-semibold text-slate-800">Server-Side AI & Fallback</p>
                <p className="mt-1">
                  Requests call <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] ring-1 ring-slate-200">/api/analyze</code> on the server. API keys are never exposed in frontend bundles. When AI is unavailable, unconfigured, or rate-limited, BriefReady transparently runs its local deterministic analyzer.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="font-semibold text-slate-800">Local Browser Persistence</p>
                <p className="mt-1">
                  Active drafts are stored only in this browser via <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] ring-1 ring-slate-200">localStorage</code> (maximum input size: 25,000 characters).
                </p>
              </div>
              {hasAnalysis || hasSavedWorkspace ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearProject();
                      onClose();
                    }}
                    className="min-h-[44px] rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500 sm:min-h-0"
                  >
                    Clear All Local Workspace Data
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {panelId === 'help' ? (
            <div className="space-y-2.5 text-xs leading-relaxed text-slate-600">
              <p>
                <strong className="text-slate-900">1. Assumption Firewall:</strong> Only explicitly requested items with exact verbatim evidence inside the original client message enter confirmed brief sections.
              </p>
              <p>
                <strong className="text-slate-900">2. Interactive Donut & Overview:</strong> Click any status card or donut segment to filter and expand that category in Requirements Overview. Click <strong className="text-slate-900">Inspect Evidence</strong> on any item to view its exact highlighted source quotation.
              </p>
              <p>
                <strong className="text-slate-900">3. Editable Project Brief:</strong> Wordsmith confirmed sections freely without altering underlying client evidence or agreement status.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
