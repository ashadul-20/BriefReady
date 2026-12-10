export function ErrorState({ title = 'Analysis issue', message, onDismiss = null }) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
    >
      <div>
        <p className="font-semibold text-rose-950">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-rose-800">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md px-2 py-1 text-xs font-medium text-rose-800 transition hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
