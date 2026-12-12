const STAGES = [
  { number: '1', label: 'Extract' },
  { number: '2', label: 'Verify' },
  { number: '3', label: 'Structure' },
];

export function BottomWorkflowStrip() {
  return (
    <footer
      aria-label="BriefReady workflow summary"
      className="flex shrink-0 flex-col gap-2 rounded-2xl border border-indigo-200/70 bg-indigo-50/60 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="text-xs font-bold tracking-tight text-indigo-950">
        From conversation to clarity
      </span>

      <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
        {STAGES.map((stage, idx) => (
          <li key={stage.number} className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-2xs">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                {stage.number}
              </span>
              <span>{stage.label}</span>
            </span>
            {idx < STAGES.length - 1 ? (
              <svg
                className="h-3.5 w-4 text-indigo-400"
                viewBox="0 0 16 14"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 7h13m0 0l-4-4m4 4l-4 4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : null}
          </li>
        ))}
      </ol>

      <span className="text-xs font-semibold text-indigo-700">
        Smarter briefs. Better decisions.
      </span>
    </footer>
  );
}
