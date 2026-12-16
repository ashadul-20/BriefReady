import { CONVERSATION_SPEAKERS } from '../analysis/conversationThread.js';

export const SAMPLE_CONVERSATION_THREAD = [
  {
    id: 'msg-1',
    speaker: 'client',
    timestamp: 'Mar 10, 10:15 AM',
    text: 'We need a dental clinic website with a doctor directory and online appointment requests.',
  },
  {
    id: 'msg-2',
    speaker: 'developer',
    timestamp: 'Mar 10, 11:00 AM',
    text: 'We can also add an AI symptom checker chatbot if you would like.',
  },
  {
    id: 'msg-3',
    speaker: 'client',
    timestamp: 'Mar 11, 09:30 AM',
    text: 'Earlier I asked for SMS appointment confirmations, but actually switch that to email confirmations instead.',
  },
  {
    id: 'msg-4',
    speaker: 'client',
    timestamp: 'Mar 11, 02:45 PM',
    text: 'We do not want online payments on the website.',
  },
];

export function ConversationComposer({
  messages,
  onChangeMessages,
  disabled = false,
  fillHeight = false,
}) {
  function handleAddMessage(defaultSpeaker = 'client') {
    const nextIndex = messages.length + 1;
    const nextId = `msg-${Date.now()}-${nextIndex}`;
    onChangeMessages([
      ...messages,
      {
        id: nextId,
        speaker: defaultSpeaker,
        timestamp: '',
        text: '',
      },
    ]);
  }

  function handleUpdateMessage(index, patch) {
    const updated = messages.map((msg, i) =>
      i === index ? { ...msg, ...patch } : msg
    );
    onChangeMessages(updated);
  }

  function handleDeleteMessage(index) {
    const updated = messages.filter((_, i) => i !== index);
    onChangeMessages(updated);
  }

  function handleLoadSample() {
    onChangeMessages(
      SAMPLE_CONVERSATION_THREAD.map((m, idx) => ({
        ...m,
        id: `sample-${idx + 1}`,
      }))
    );
  }

  return (
    <div
      className={`flex flex-col gap-3 ${
        fillHeight ? 'min-h-0 flex-1' : ''
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Add messages in chronological order. Missing dates are left blank and never fabricated.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={handleLoadSample}
            className="min-h-[36px] rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3 py-1.5 text-xs font-medium text-indigo-800 transition hover:border-indigo-300 hover:bg-indigo-100/80 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            Load Sample Thread
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleAddMessage('client')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
          >
            <span aria-hidden="true">+</span>
            <span>Add Message</span>
          </button>
        </div>
      </div>

      {/* Message List or Empty State */}
      {messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-200 bg-slate-50/60 px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No conversation messages yet
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Add messages from your client, developer/team, or other stakeholders in chronological order to trace every requirement back to its exact message.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleAddMessage('client')}
              className="min-h-[40px] rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              + Add First Message
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={handleLoadSample}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              Load Sample Thread
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`space-y-2.5 overflow-y-auto pr-1 ${
            fillHeight ? 'min-h-[180px] flex-1' : 'max-h-[24rem]'
          }`}
          data-testid="conversation-message-list"
        >
          {messages.map((msg, index) => {
            const msgNum = index + 1;
            const isEmptyText =
              typeof msg.text !== 'string' || msg.text.trim().length === 0;
            return (
              <div
                key={msg.id || msgNum}
                className="rounded-2xl border border-indigo-200/70 bg-slate-50/55 p-3.5 transition focus-within:border-indigo-400 focus-within:bg-white"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-indigo-100/80 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                      Message #{msgNum}
                    </span>

                    <select
                      aria-label={`Speaker for message ${msgNum}`}
                      value={msg.speaker || 'client'}
                      disabled={disabled}
                      onChange={(e) =>
                        handleUpdateMessage(index, { speaker: e.target.value })
                      }
                      className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {CONVERSATION_SPEAKERS.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      aria-label={`Date and time for message ${msgNum}`}
                      value={msg.timestamp ?? ''}
                      disabled={disabled}
                      onChange={(e) =>
                        handleUpdateMessage(index, { timestamp: e.target.value })
                      }
                      placeholder="Optional date/time"
                      className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:w-44"
                    />
                  </div>

                  <button
                    type="button"
                    aria-label={`Delete message ${msgNum}`}
                    disabled={disabled}
                    onClick={() => handleDeleteMessage(index)}
                    className="min-h-[34px] rounded-lg border border-rose-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>

                <textarea
                  aria-label={`Message ${msgNum} text`}
                  value={msg.text ?? ''}
                  disabled={disabled}
                  onChange={(e) =>
                    handleUpdateMessage(index, { text: e.target.value })
                  }
                  placeholder={`Enter message #${msgNum} text verbatim...`}
                  rows={2}
                  className={`w-full resize-y rounded-xl border bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-3 ${
                    isEmptyText
                      ? 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/12'
                      : 'border-indigo-200/70 focus:border-indigo-500 focus:ring-indigo-500/12'
                  }`}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
