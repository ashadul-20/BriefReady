import { ArrowRightIcon, RocketIcon } from './StatusIcons.jsx';

export function ViewBriefCtaCard({ onOpenBrief }) {
  return (
    <button
      type="button"
      onClick={onOpenBrief}
      className="group relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-5 text-left text-white shadow-md shadow-indigo-500/20 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-500/25 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
    >
      <div
        className="pointer-events-none -right-8 -top-10 h-32 w-32 rounded-full bg-white/10 blur-xl absolute"
        aria-hidden="true"
      />
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-xs">
          <RocketIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight text-white">
            View Your Project Brief
          </h3>
          <p className="mt-0.5 text-xs text-indigo-100">
            Edit, refine and export your verified project brief.
          </p>
        </div>
      </div>

      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-indigo-700 shadow-xs transition-transform duration-200 group-hover:translate-x-0.5"
        aria-hidden="true"
      >
        <ArrowRightIcon className="h-4 w-4" />
      </span>
    </button>
  );
}
