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
      className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="request-input-heading"
            className="text-base font-semibold text-slate-900"
          >
            Client Request
          </h2>
          <p className="text-xs text-slate-500">
            Paste raw client emails, chat threads, or discovery notes. Original wording and whitespace are preserved verbatim.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(EXAMPLE_REQUESTS[0].text)}
          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          Load Example Request
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500">Examples:</span>
        {EXAMPLE_REQUESTS.map((example) => (
          <button
            key={example.id}
            type="button"
            onClick={() => onChange(example.text)}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
          className={`w-full flex-1 resize-y rounded-lg border bg-slate-50/50 p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 ${
            validationError || overLimit
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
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
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={isAnalysing}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAnalysing ? 'Analysing…' : 'Analyse Request'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
