import { useState } from 'react';
import { EXAMPLE_REQUESTS, MAX_REQUEST_LENGTH } from '../utils/briefAdapter.js';
import { countLines } from '../utils/text.js';
import { ErrorState } from './ErrorState.jsx';

const SOURCE_TYPES = [
  { id: 'whatsapp', label: 'WhatsApp Message' },
  { id: 'email', label: 'Email' },
  { id: 'meeting', label: 'Meeting Notes' },
  { id: 'brief', label: 'Project Brief' },
  { id: 'other', label: 'Other' },
];

const QUICK_EXAMPLES = [
  {
    id: 'portfolio',
    label: 'Photography Portfolio',
    text: EXAMPLE_REQUESTS[0].text,
    icon: (
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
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
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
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
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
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
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 16.5s-6-3.8-6-8.1A3.4 3.4 0 0110 6a3.4 3.4 0 016 2.4c0 4.3-6 8.1-6 8.1z" />
      </svg>
    ),
  },
  {
    id: 'mixed',
    label: 'Mixed & Conflicting Request',
    text: EXAMPLE_REQUESTS[2].text,
    icon: (
      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 4v12M5.5 7.5h9M4 11.5l1.5-4 1.5 4M13 11.5l1.5-4 1.5 4" />
      </svg>
    ),
  },
];

export function RequestInputPanel({
  value,
  onChange,
  onAnalyse,
  onClear,
  onDismissError,
  validationError,
  isAnalysing,
  compact = false,
  fillHeight = false,
}) {
  const [selectedSource, setSelectedSource] = useState('whatsapp');
  const [pasteNotice, setPasteNotice] = useState(null);

  const lineCount = countLines(value);
  const charCount = value.length;
  const overLimit = charCount > MAX_REQUEST_LENGTH;

  function handleSubmit(event) {
    event.preventDefault();
    onAnalyse();
  }

  async function handlePaste() {
    setPasteNotice(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const pasted = await navigator.clipboard.readText();
        if (typeof pasted === 'string' && pasted.length > 0) {
          onChange(pasted);
          return;
        }
        setPasteNotice('Clipboard is empty.');
        return;
      }
    } catch {
      // Clipboard read blocked by browser permissions.
    }
    setPasteNotice('Paste blocked by browser—press Ctrl+V inside the box.');
  }

  return (
    <section
      aria-labelledby="request-input-heading"
      className={`flex flex-col rounded-2xl border border-indigo-200/75 bg-white p-4 shadow-md shadow-indigo-950/[0.04] sm:p-5 ${
        fillHeight ? 'lg:h-full lg:min-h-0' : ''
      }`}
    >
      {/* Composer Header + Compact SOURCE Dropdown */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M10 2.5l1.3 4.1 4.1 1.3-4.1 1.3L10 13.3l-1.3-4.1-4.1-1.3 4.1-1.3L10 2.5zM15.3 12.2l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1z" />
            </svg>
          </span>
          <div>
            <h2
              id="request-input-heading"
              className="text-base font-bold tracking-tight text-slate-900 sm:text-lg"
            >
              Start with a client request
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Paste an email, chat conversation or discovery note. Your original wording stays intact.
            </p>
          </div>
        </div>

        {/* UI-only SOURCE selector dropdown (never modifies rawRequest) */}
        {!compact ? (
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1">
            <label
              htmlFor="request-source-select"
              className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500"
            >
              Source
            </label>
            <select
              id="request-source-select"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="bg-transparent text-xs font-semibold text-indigo-700 focus:outline-none"
            >
              {SOURCE_TYPES.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {/* Five Quick Example Scenarios */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {QUICK_EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => {
              setPasteNotice(null);
              onChange(example.text);
            }}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-indigo-200/70 bg-indigo-50/65 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-100/75 hover:text-indigo-800 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <span className="text-indigo-600">{example.icon}</span>
            <span>{example.label}</span>
          </button>
        ))}
      </div>

      {/* Textarea Header with Client Request label + Paste button */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-1 rounded-full bg-indigo-600" aria-hidden="true" />
          <label
            htmlFor="client-request-textarea"
            className="text-xs font-semibold text-slate-800"
          >
            Client Request
          </label>
          {pasteNotice ? (
            <span className="text-[11px] text-amber-700">{pasteNotice}</span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={handlePaste}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-2xs transition hover:border-indigo-200 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <rect x="6" y="4.5" width="9" height="11.5" rx="1.5" />
            <path strokeLinecap="round" d="M8.5 4.5V3.5h4v1" />
          </svg>
          <span>Paste</span>
        </button>
      </div>

      {/* Writing Surface */}
      <form onSubmit={handleSubmit} className="mt-1.5 flex min-h-0 flex-1 flex-col">
        <textarea
          id="client-request-textarea"
          value={value}
          onChange={(event) => {
            if (pasteNotice) setPasteNotice(null);
            onChange(event.target.value);
          }}
          placeholder={`Paste your client's request here...\n\nInclude requested features, timelines, responsibilities, exclusions, preferences or anything discussed.`}
          rows={compact ? 6 : 6}
          aria-invalid={Boolean(validationError)}
          aria-describedby="request-input-meta"
          className={`w-full flex-1 resize-y rounded-xl border bg-slate-50/55 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition duration-150 focus:bg-white focus:outline-none focus:ring-4 ${
            fillHeight ? 'min-h-[110px] lg:min-h-0 lg:resize-none' : ''
          } ${
            validationError || overLimit
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/15'
              : 'border-indigo-200/80 focus:border-indigo-500 focus:ring-indigo-500/12'
          }`}
        />

        {validationError ? (
          <div className="mt-2">
            <ErrorState
              title="Cannot analyze request"
              message={validationError}
              onDismiss={onDismissError}
            />
          </div>
        ) : null}

        {/* Character Counter + Privacy Indicator */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={`font-medium tabular-nums ${
              overLimit ? 'text-rose-700' : 'text-slate-500'
            }`}
          >
            {lineCount} {lineCount === 1 ? 'line' : 'lines'} &middot;{' '}
            {charCount.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()} characters
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 2.8l5.5 2.2v4.6c0 3.6-2.3 6.5-5.5 7.6-3.2-1.1-5.5-4-5.5-7.6V5L10 2.8z" />
            </svg>
            Your data is private
          </span>
        </div>

        {/* Footer with Privacy & AI Disclosure, Clear, and Analyze Request */}
        <div
          id="request-input-meta"
          className="mt-2 flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 text-[11px] leading-snug text-slate-600">
            <svg className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="4.5" y="9" width="11" height="8" rx="1.8" />
              <path strokeLinecap="round" d="M7 9V6.8a3 3 0 016 0V9" />
            </svg>
            <span>
              <strong className="font-semibold text-slate-700">Privacy &amp; AI disclosure:</strong>{' '}
              Clicking Analyze Request sends the request text to{' '}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-indigo-700">/api/analyze</code>{' '}
              for Gemini interpretation and Assumption Firewall verification, with deterministic local fallback when server AI is unavailable.
            </span>
          </p>

          <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setPasteNotice(null);
                onClear();
              }}
              disabled={value.length === 0 || isAnalysing}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={isAnalysing}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition duration-150 hover:from-indigo-700 hover:via-violet-700 hover:to-purple-700 active:scale-[0.985] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial sm:text-sm"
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
