import { EXAMPLE_REQUESTS, MAX_REQUEST_LENGTH } from '../utils/briefAdapter.js';
import { countLines } from '../utils/text.js';
import { ErrorState } from './ErrorState.jsx';

export function RequestInputPanel({
  value,
  onChange,
  onAnalyse,
  onClear,
  onDismissError,
  validationError,
  isAnalysing,
  compact = false,
}) {
  const lineCount = countLines(value);
  const charCount = value.length;
  const overLimit = charCount > MAX_REQUEST_LENGTH;

  function handleSubmit(event) {
    event.preventDefault();
    onAnalyse();
  }

  return (
    <section
      aria-labelledby="request-input-heading"
      className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="request-input-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Client Request
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Paste raw client emails, chat threads, or discovery notes. Original wording and whitespace are preserved verbatim.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(EXAMPLE_REQUESTS[0].text)}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-3 sm:py-1.5"
        >
          Load Example Request
        </button>
      </div>

      <div className="mb-3.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500">Examples:</span>
        {EXAMPLE_REQUESTS.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => onChange(example.text)}
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-[11px]"
          >
            {example.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
        <label htmlFor="client-request-textarea" className="sr-only">
          Client project request
        </label>
        <textarea
          id="client-request-textarea"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Example: I need a photography portfolio website with a gallery. We don't need a contact form, maybe add a blog later. Budget is $1,500 and launch before next month..."
          rows={compact ? 6 : 11}
          aria-invalid={Boolean(validationError)}
          aria-describedby="request-input-meta"
          className={`w-full flex-1 resize-y rounded-xl border bg-slate-50/60 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
            validationError || overLimit
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/20'
          }`}
        />

        {validationError ? (
          <div className="mt-3">
            <ErrorState
              title="Cannot analyse request"
              message={validationError}
              onDismiss={onDismissError}
            />
          </div>
        ) : null}

        <p className="mt-3.5 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
          <span className="font-semibold text-indigo-950">Privacy &amp; AI notice:</span>{' '}
          When you click <span className="font-medium text-slate-800">Analyse Request</span>, only the
          client message text above is sent to BriefReady&apos;s server endpoint for
          semantic interpretation via Google&apos;s Gemini API, then strictly verified by
          our local Assumption Firewall. If server AI is unavailable, analysis falls back
          locally in your browser.
        </p>

        <div
          id="request-input-meta"
          className="mt-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <span
            className={`text-xs ${
              overLimit ? 'font-medium text-rose-700' : 'text-slate-500'
            }`}
          >
            {lineCount} {lineCount === 1 ? 'line' : 'lines'} ·{' '}
            {charCount.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()} chars
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              disabled={value.length === 0 || isAnalysing}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={isAnalysing}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:from-indigo-700 hover:to-violet-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
            >
              {isAnalysing ? 'Analysing…' : 'Analyse Request'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
