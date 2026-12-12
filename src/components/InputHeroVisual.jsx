import { ShieldIcon, StatusCategoryIcon } from './StatusIcons.jsx';

export function InputHeroVisual() {
  return (
    <div
      aria-hidden="true"
      className="hidden items-center justify-end gap-2 rounded-2xl border border-indigo-200/70 bg-white/80 px-3.5 py-2.5 shadow-xs backdrop-blur-xs lg:inline-flex"
    >
      {/* Node 1: Client Request */}
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
        <svg className="h-3.5 w-3.5 text-slate-500" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 5.5h11M4.5 10h11M4.5 14.5h6.5" />
        </svg>
        <span className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">
          Client Request
        </span>
      </div>

      <svg className="h-3.5 w-4 shrink-0 text-indigo-400" viewBox="0 0 16 14" fill="none">
        <path d="M1 7h13m0 0l-4-4m4 4l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* Node 2: Verification Shield */}
      <div className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5">
        <ShieldIcon className="h-3.5 w-3.5 text-indigo-600" />
        <span className="text-[11px] font-semibold text-indigo-800 whitespace-nowrap">
          Verified
        </span>
      </div>

      <svg className="h-3.5 w-4 shrink-0 text-indigo-400" viewBox="0 0 16 14" fill="none">
        <path d="M1 7h13m0 0l-4-4m4 4l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* Node 3: Structured Brief */}
      <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5">
        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-white">
          <StatusCategoryIcon categoryKey="confirmed" className="h-2.5 w-2.5" />
        </span>
        <span className="text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
          Structured Brief
        </span>
      </div>
    </div>
  );
}
