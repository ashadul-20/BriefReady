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
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:sticky lg:top-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            id="evidence-viewer-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Original Client Message
          </h3>
          <p className="text-xs text-slate-500">
            {hasValidRange
              ? `Highlighting ${selectedFinding.id} (${selectedFinding.start}–${selectedFinding.end})`
              : 'Select "Inspect evidence" on any card to locate its exact quote.'}
          </p>
        </div>

        {hasValidRange ? (
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Clear highlight
          </button>
        ) : null}
      </div>

      <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800">
        {hasValidRange ? (
          <>
            <span>{before}</span>
            <mark className="rounded-xs bg-amber-200 px-0.5 font-semibold text-slate-950 ring-1 ring-amber-400">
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
