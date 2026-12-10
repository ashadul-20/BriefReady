export function LoadingState({ message = 'Running requirement analysis pipeline…' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs"
    >
      <div
        className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600"
        aria-hidden="true"
      />
      <p className="text-sm font-medium text-slate-800">{message}</p>
      <p className="mt-1 text-xs text-slate-500">
        Splitting clauses, verifying evidence offsets, classifying scope, and prioritizing questions.
      </p>
    </div>
  );
}
