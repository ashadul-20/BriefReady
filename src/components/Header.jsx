export function Header({
  hasAnalysis,
  restoredFromStorage,
  onNewAnalysis,
  onClearProject,
}) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-xs">
            BR
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                BriefReady
              </h1>
              {restoredFromStorage ? (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  Saved workspace restored
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">
              Turn one vague client request into a clear, evidence-linked project brief.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
            Evidence-linked · No silent assumptions
          </span>

          {hasAnalysis ? (
            <>
              <button
                type="button"
                onClick={onNewAnalysis}
                className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:py-1.5"
              >
                New Analysis
              </button>
              <button
                type="button"
                onClick={onClearProject}
                className="min-h-[44px] rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500 sm:min-h-0 sm:py-1.5"
              >
                Clear Project
              </button>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
