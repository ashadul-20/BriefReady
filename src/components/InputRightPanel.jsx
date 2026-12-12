import { DISTRIBUTION_CATEGORIES } from '../utils/chartDistribution.js';
import { StatusCategoryIcon } from './StatusIcons.jsx';

export function InputRightPanel() {
  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      {/* 1. Requirement Status Legend */}
      <section
        aria-labelledby="status-legend-heading"
        className="rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-sm shadow-indigo-950/[0.03]"
      >
        <h2
          id="status-legend-heading"
          className="text-sm font-bold tracking-tight text-slate-900"
        >
          Requirement Status Legend
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          See how BriefReady categorizes requirements.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {DISTRIBUTION_CATEGORIES.map((category, idx) => (
            <div
              key={category.key}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${category.cardBgClass} ${
                idx === DISTRIBUTION_CATEGORIES.length - 1 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full shadow-2xs ${category.iconBgClass}`}
              >
                <StatusCategoryIcon categoryKey={category.key} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {category.cardTitle}
                </p>
                <p className={`truncate text-[10px] font-medium ${category.textAccentClass}`}>
                  {category.subtitle}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Illustrative Output Preview */}
      <section
        aria-labelledby="illustrative-output-heading"
        className="flex flex-1 flex-col justify-between rounded-2xl border border-indigo-200/70 bg-white p-4 shadow-sm shadow-indigo-950/[0.03]"
      >
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <h2
              id="illustrative-output-heading"
              className="text-sm font-bold tracking-tight text-slate-900"
            >
              Example of BriefReady Output
            </h2>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-700 whitespace-nowrap">
              Illustrative Preview
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {/* Sample Confirmed Requirement */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Image Gallery
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  <StatusCategoryIcon categoryKey="confirmed" className="h-2.5 w-2.5" />
                  Confirmed
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600">
                Source quote:{' '}
                <mark className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[10px] text-indigo-900 ring-1 ring-indigo-200/70">
                  &ldquo;with a gallery&rdquo;
                </mark>
              </p>
            </div>

            {/* Sample Clarification Question */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Clarification Question
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  <StatusCategoryIcon categoryKey="unclear" className="h-2.5 w-2.5" />
                  Unclear
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                &ldquo;Should a blog section be included in phase one?&rdquo;
              </p>
            </div>
          </div>
        </div>

        <p className="mt-2.5 text-[10px] text-slate-400">
          Static illustrative example only &mdash; real briefs are generated strictly from your client&apos;s words.
        </p>
      </section>
    </div>
  );
}
