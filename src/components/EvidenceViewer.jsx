import { resolveEvidenceMessageAttribution } from '../analysis/conversationThread.js';

const SPEAKER_BADGE_CLASSES = {
  client: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  developer: 'border-amber-200 bg-amber-50 text-amber-800',
  other: 'border-slate-200 bg-slate-100 text-slate-700',
};

export function EvidenceViewer({
  rawRequest,
  selectedFinding,
  onClearSelection,
  conversationMeta = null,
}) {
  if (typeof rawRequest !== 'string' || rawRequest.length === 0) {
    return null;
  }

  const messageSpans = Array.isArray(conversationMeta?.messageSpans)
    ? conversationMeta.messageSpans
    : [];
  const isConversation = messageSpans.length > 0;

  const hasValidRange =
    selectedFinding &&
    Number.isInteger(selectedFinding.start) &&
    Number.isInteger(selectedFinding.end) &&
    selectedFinding.start >= 0 &&
    selectedFinding.end > selectedFinding.start &&
    selectedFinding.end <= rawRequest.length;

  const attribution = hasValidRange
    ? selectedFinding.messageAttribution ??
      resolveEvidenceMessageAttribution(
        messageSpans,
        selectedFinding.start,
        selectedFinding.end
      )
    : null;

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
            {isConversation ? 'Original Conversation Thread' : 'Original Client Message'}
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

      {attribution ? (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs"
          data-testid="evidence-message-attribution"
        >
          <span className="font-semibold text-slate-800">
            Message #{attribution.messageNumber}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              SPEAKER_BADGE_CLASSES[attribution.speaker] ?? SPEAKER_BADGE_CLASSES.other
            }`}
          >
            {attribution.speakerLabel}
          </span>
          {attribution.timestamp ? (
            <span className="text-[11px] font-medium text-slate-600">
              {attribution.timestamp}
            </span>
          ) : null}
        </div>
      ) : null}

      {isConversation ? (
        <div className="max-h-[26rem] space-y-2.5 overflow-y-auto pr-0.5">
          {messageSpans.map((span) => {
            const msgText = rawRequest.slice(span.textStart, span.textEnd);
            const isMatchedMessage =
              attribution && attribution.messageNumber === span.messageNumber;
            const localBefore = isMatchedMessage
              ? msgText.slice(0, attribution.localStart)
              : msgText;
            const localHighlight = isMatchedMessage
              ? msgText.slice(attribution.localStart, attribution.localEnd)
              : '';
            const localAfter = isMatchedMessage
              ? msgText.slice(attribution.localEnd)
              : '';

            return (
              <div
                key={span.messageId || span.messageNumber}
                className={`rounded-xl border p-3 transition ${
                  isMatchedMessage
                    ? 'border-amber-300 bg-amber-50/35 ring-1 ring-amber-200'
                    : 'border-slate-200 bg-slate-50/80'
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-700">
                    Message #{span.messageNumber}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${
                      SPEAKER_BADGE_CLASSES[span.speaker] ?? SPEAKER_BADGE_CLASSES.other
                    }`}
                  >
                    {span.speakerLabel}
                  </span>
                  {span.timestamp ? (
                    <span className="font-medium text-slate-500">{span.timestamp}</span>
                  ) : null}
                </div>
                <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-800">
                  {isMatchedMessage ? (
                    <>
                      <span>{localBefore}</span>
                      <mark className="rounded-xs bg-amber-200 px-1 py-0.5 font-semibold text-slate-950 ring-1 ring-amber-400">
                        {localHighlight}
                      </mark>
                      <span>{localAfter}</span>
                    </>
                  ) : (
                    <span>{msgText}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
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
      )}
    </aside>
  );
}
