export function EvidenceViewer({ rawRequest, selectedFinding, onClearSelection }) {
  if (typeof rawRequest !== 'string' || rawRequest.length === 0) {
    return null;
  }

  const hasValidRange =
    selectedFinding &&
    Number.isInteger(selectedFinding.start) &&
    Number.isInteger(selectedFinding.end) &&
    selectedFinding.start >= 0 &&
    selectedFinding.end > selectedFinding.start &&
    selectedFinding.end <= rawRequest.length;

  const before = hasValidRange ? rawRequest.slice(0, selectedFinding.start) : rawRequest;
  const highlight = hasValidRange
    ? rawRequest.slice(selectedFinding.start, selectedFinding.end)
    : '';
  const after = hasValidRange ? rawRequest.slice(selectedFinding.end) : '';

  return (
    <aside
      aria-labelledby="evidence-viewer-heading"
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id="evidence-viewer-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Original Client Message
          </h3>
          <p className="text-xs text-slate-500">
            {hasValidRange
              ? `Highlighting ${selectedFinding.id} (chars ${selectedFinding.start}–${selectedFinding.end})`
              : 'Select "Inspect Evidence" on any card to locate its exact quote.'}
          </p>
        </div>

        {hasValidRange ? (
          <button
            type="button"
            onClick={onClearSelection}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0"
          >
            Clear highlight
          </button>
        ) : null}
      </div>

      <div className="max-h-[26rem] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800">
        {hasValidRange ? (
          <>
            <span>{before}</span>
            <mark className="rounded-xs bg-amber-200 px-1 py-0.5 font-semibold text-slate-950 ring-1 ring-amber-400">
              {highlight}
            </mark>
            <span>{after}</span>
          </>
        ) : (
          <span>{rawRequest}</span>
        )}
      </div>
    </aside>
  );
}
