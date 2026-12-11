export function LoadingState({ message = 'Analyzing client request...' }) {
  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-indigo-200/80 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
          <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3.2a4.8 4.8 0 00-4.8 4.8H4z" />
          </svg>
        </span>
        <div>
          <p className="text-base font-semibold text-slate-900">{message}</p>
          <p className="mt-1 text-sm text-slate-600">
            Extracting requirements, verifying exact client quotations through the Assumption Firewall, and prioritizing open questions.
          </p>
        </div>
      </div>
    </section>
  );
}

export default LoadingState;
