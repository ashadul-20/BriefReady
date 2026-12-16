import { useState } from 'react';
import { serializeConversationMessages } from '../analysis/conversationThread.js';
import { EXAMPLE_REQUESTS, MAX_REQUEST_LENGTH } from '../utils/briefAdapter.js';
import { ConversationComposer } from './ConversationComposer.jsx';
import { ErrorState } from './ErrorState.jsx';

const QUICK_EXAMPLES = [
  {
    id: 'portfolio',
    label: 'Photography Portfolio',
    text: EXAMPLE_REQUESTS[0].text,
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <rect x="3" y="5" width="14" height="11" rx="2" />
        <circle cx="10" cy="10.5" r="2.4" />
        <path strokeLinecap="round" d="M7.5 5l1-1.6h3l1 1.6" />
      </svg>
    ),
  },
  {
    id: 'ecommerce',
    label: 'E-commerce Store',
    text: EXAMPLE_REQUESTS[1].text,
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 4.5h2l1.6 7.5h7.6l1.3-5.2H6.1" />
        <circle cx="8" cy="15.2" r="1.1" fill="currentColor" />
        <circle cx="13.8" cy="15.2" r="1.1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'restaurant',
    label: 'Restaurant Website',
    text: `We need a website for our family restaurant showing our menu and food prices.
Customers should be able to book a table online and receive an email confirmation.
Payment will be collected in person; we do not want online payments. Maybe add food delivery in phase 2.`,
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path strokeLinecap="round" d="M6.5 3.5v5a2 2 0 002 2v6M6.5 3.5v4M9 3.5v4M13.5 3.5v13M13.5 3.5c1.5.8 2 2.4 2 4.2h-2" />
      </svg>
    ),
  },
  {
    id: 'healthcare',
    label: 'Healthcare Booking',
    text: `We need a website for our dental clinic. Patients should view doctors and request appointments online.
Receptionists manage appointments and administrators edit doctor profiles.
We are considering SMS reminders, not decided yet. We do not want online payments.`,
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 16.5s-6-3.8-6-8.1A3.4 3.4 0 0110 6a3.4 3.4 0 016 2.4c0 4.3-6 8.1-6 8.1z" />
      </svg>
    ),
  },
  {
    id: 'mixed',
    label: 'Mixed & Conflicting',
    text: EXAMPLE_REQUESTS[2].text,
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 4v12M5.5 7.5h9M4 11.5l1.5-4 1.5 4M13 11.5l1.5-4 1.5 4" />
      </svg>
    ),
  },
];

export function RequestInputPanel({
  value,
  onChange,
  inputMode = 'single',
  onInputModeChange = null,
  conversationMessages = [],
  onConversationMessagesChange = null,
  onAnalyse,
  onClear,
  onDismissError,
  validationError,
  isAnalysing,
  compact = false,
  fillHeight = false,
}) {
  const [pendingExample, setPendingExample] = useState(null);

  const isConversationMode = inputMode === 'conversation';
  const charCount = isConversationMode
    ? serializeConversationMessages(conversationMessages).canonicalTranscript.length
    : value.length;
  const hasAnyContent = isConversationMode
    ? conversationMessages.length > 0
    : value.length > 0;
  const overLimit = charCount > MAX_REQUEST_LENGTH;
  const matchedExample = QUICK_EXAMPLES.find((ex) => ex.text === value) ?? null;

  function handleExampleClick(example) {
    // Protect user-entered text that differs from preset examples
    if (value.trim().length > 0 && !matchedExample) {
      setPendingExample(example);
      return;
    }
    setPendingExample(null);
    onChange(example.text);
  }

  function handleConfirmReplace() {
    if (!pendingExample) return;
    onChange(pendingExample.text);
    setPendingExample(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    onAnalyse();
  }

  return (
    <section
      aria-labelledby="request-input-heading"
      className={`flex flex-col rounded-[26px] border border-indigo-200/75 bg-white/95 p-5 shadow-xl shadow-indigo-950/[0.05] sm:p-6 ${
        fillHeight ? 'lg:h-full lg:min-h-0' : ''
      }`}
    >
      {/* Composer Header + Mode Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-600 text-white shadow-sm shadow-indigo-500/25">
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M10 2.5l1.3 4.1 4.1 1.3-4.1 1.3L10 13.3l-1.3-4.1-4.1-1.3 4.1-1.3L10 2.5zM15.3 12.2l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1z" />
            </svg>
          </span>
          <div className="min-w-0">
            <h2
              id="request-input-heading"
              className="text-base font-bold tracking-tight text-slate-900 sm:text-lg"
            >
              Start with a client request
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">
              {isConversationMode
                ? 'Track multi-message threads across Client, Developer/Team and Other speakers.'
                : 'Paste an email, conversation or discovery note. Your original wording stays intact.'}
            </p>
          </div>
        </div>

        {onInputModeChange ? (
          <div
            role="group"
            aria-label="Input mode"
            className="inline-flex shrink-0 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-1"
          >
            <button
              type="button"
              aria-pressed={!isConversationMode}
              disabled={isAnalysing}
              onClick={() => {
                setPendingExample(null);
                onInputModeChange('single');
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                !isConversationMode
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Single Request
            </button>
            <button
              type="button"
              aria-pressed={isConversationMode}
              disabled={isAnalysing}
              onClick={() => {
                setPendingExample(null);
                onInputModeChange('conversation');
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                isConversationMode
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Conversation
            </button>
          </div>
        ) : null}
      </div>

      {!isConversationMode ? (
        <>
          {/* Five One-Click Client Examples in One Horizontal Desktop Row */}
          <div
            role="group"
            aria-label="Client request examples"
            className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
          >
            {QUICK_EXAMPLES.map((example) => {
              const isSelected = matchedExample?.id === example.id;
              return (
                <button
                  key={example.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleExampleClick(example)}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelected
                      ? 'border-indigo-400 bg-indigo-100/80 text-indigo-900 shadow-2xs ring-1 ring-indigo-300/60'
                      : 'border-indigo-200/70 bg-indigo-50/60 text-slate-800 hover:border-indigo-300 hover:bg-indigo-100/70 hover:text-indigo-800'
                  }`}
                >
                  <span className="shrink-0 text-indigo-600">{example.icon}</span>
                  <span className="truncate">{example.label}</span>
                </button>
              );
            })}
          </div>

          {/* Safe Replacement Confirmation Banner (Protects User-Entered Text) */}
          {pendingExample ? (
            <div
              role="alertdialog"
              aria-label="Confirm replacing current request text"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-950"
            >
              <span>
                Replace your current text with <strong>{pendingExample.label}</strong>?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingExample(null)}
                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Keep mine
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReplace}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Replace
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Writing Surface */}
      <form onSubmit={handleSubmit} className="mt-4 flex min-h-0 flex-1 flex-col">
        {isConversationMode ? (
          <ConversationComposer
            messages={conversationMessages}
            onChangeMessages={(next) => onConversationMessagesChange?.(next)}
            disabled={isAnalysing}
            fillHeight={fillHeight}
          />
        ) : (
          <>
            <label htmlFor="client-request-textarea" className="sr-only">
              Client Request
            </label>
            <textarea
              id="client-request-textarea"
              value={value}
              onChange={(event) => {
                if (pendingExample) setPendingExample(null);
                onChange(event.target.value);
              }}
              placeholder="Paste your client's request here..."
              rows={compact ? 6 : 8}
              aria-invalid={Boolean(validationError)}
              aria-describedby="request-input-meta"
              className={`w-full flex-1 resize-y rounded-2xl border bg-slate-50/45 p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition duration-150 focus:bg-white focus:outline-none focus:ring-4 sm:p-5 sm:text-[15px] ${
                fillHeight ? 'min-h-[150px] lg:min-h-0 lg:resize-none' : ''
              } ${
                validationError || overLimit
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/15'
                  : 'border-indigo-200/80 focus:border-indigo-500 focus:ring-indigo-500/12'
              }`}
            />
          </>
        )}

        {validationError ? (
          <div className="mt-3">
            <ErrorState
              title="Cannot analyze request"
              message={validationError}
              onDismiss={onDismissError}
            />
          </div>
        ) : null}

        {/* Clean Single-Row Footer: Left Privacy | Middle Char Count | Right Actions */}
        <div
          id="request-input-meta"
          className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
              title="Clicking Analyze Request sends your request text to /api/analyze for Gemini interpretation and Assumption Firewall verification, with deterministic local fallback when server AI is unavailable."
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 2.8l5.5 2.2v4.6c0 3.6-2.3 6.5-5.5 7.6-3.2-1.1-5.5-4-5.5-7.6V5L10 2.8z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.6 10.2l1.6 1.6 3.3-3.4" />
              </svg>
              <span>Your request is handled securely.</span>
            </span>

            <span
              className={`text-xs font-medium tabular-nums ${
                overLimit ? 'text-rose-700' : 'text-slate-500'
              }`}
            >
              {charCount.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()} characters
            </span>
          </div>

          <div className="flex w-full shrink-0 items-center justify-end gap-2.5 sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setPendingExample(null);
                onClear();
              }}
              disabled={!hasAnyContent || isAnalysing}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={isAnalysing}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition duration-150 hover:from-indigo-700 hover:via-violet-700 hover:to-purple-700 hover:shadow-lg hover:shadow-indigo-500/30 active:scale-[0.985] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
            >
              <span aria-hidden="true">&#10022;</span>
              <span>{isAnalysing ? 'Analyzing…' : 'Analyze Request'}</span>
              <span aria-hidden="true">&rarr;</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
