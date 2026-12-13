import '../styles/loadingState.css';
import { ShieldIcon } from './StatusIcons.jsx';

const ANALYSIS_STAGES = [
  {
    number: '01',
    title: 'Reading Client Request',
    shortTitle: 'Reading',
    description: 'Understanding the original client message.',
  },
  {
    number: '02',
    title: 'Extracting Requirements',
    shortTitle: 'Extracting',
    description: 'Identifying requested features, responsibilities and decisions.',
  },
  {
    number: '03',
    title: 'Verifying Source Evidence',
    shortTitle: 'Verifying',
    description: 'Checking client wording and applying the Assumption Firewall.',
  },
  {
    number: '04',
    title: 'Preparing Project Brief',
    shortTitle: 'Preparing',
    description: 'Organizing findings and clarification questions.',
  },
];

export function LoadingState({ message = "Making sense of your client's request" }) {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-labelledby="analysis-loading-heading"
      className="relative w-full max-w-[680px] rounded-[26px] border border-indigo-200/80 bg-white/95 p-6 shadow-xl shadow-indigo-950/[0.06] sm:p-8"
    >
      {/* Subtle top-center ambient accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-12 -top-px h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent"
      />

      <div className="flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
          <span className="h-1.5 w-1.5 rounded-full bg-violet-600" aria-hidden="true" />
          BriefReady Analysis
        </span>

        {/* A. Central Animated Analysis Indicator */}
        <div className="relative mt-5 flex h-20 w-20 items-center justify-center">
          <div
            aria-hidden="true"
            className="brief-loading-pulse absolute inset-0 rounded-full bg-gradient-to-tr from-indigo-400/25 via-violet-400/25 to-purple-400/20 blur-md"
          />
          <div
            aria-hidden="true"
            className="absolute inset-1 rounded-full border border-indigo-100 bg-indigo-50/50"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 80 80"
            className="brief-loading-orbit absolute inset-0 h-20 w-20"
          >
            <defs>
              <linearGradient id="briefLoadingArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4F46E5" />
                <stop offset="100%" stopColor="#9333EA" />
              </linearGradient>
            </defs>
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              stroke="url(#briefLoadingArc)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="115 214"
            />
          </svg>
          <span className="relative z-10 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-600 text-white shadow-md shadow-indigo-500/25">
            <ShieldIcon className="h-5 w-5" />
          </span>
        </div>

        {/* B & C. Headline & Supporting Message */}
        <h1
          id="analysis-loading-heading"
          className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-[2rem] sm:leading-tight"
        >
          {message}
        </h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
          Identifying requirements, checking the original evidence and preparing a clearer project brief.
        </p>

        {/* D. Four Honest Analysis Workflow Stages */}
        <div className="mt-6 w-full border-y border-slate-100 py-5">
          <ol className="relative grid grid-cols-1 gap-3.5 text-left sm:grid-cols-4 sm:gap-3 sm:text-center">
            {/* Connecting horizontal line on sm+ */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[12%] right-[12%] top-3.5 hidden h-px bg-indigo-100 sm:block"
            />
            {ANALYSIS_STAGES.map((stage) => (
              <li
                key={stage.number}
                className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:gap-2"
              >
                <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-white text-[11px] font-bold text-indigo-700 shadow-2xs tabular-nums">
                  {stage.number}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    <span className="sm:hidden">{stage.title}</span>
                    <span className="hidden sm:inline">{stage.shortTitle}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {stage.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* E. Honest Indeterminate Progress Visual */}
        <div className="mt-5 w-full max-w-md space-y-2.5">
          <div
            role="progressbar"
            aria-label="Analysis in progress"
            className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100/80"
          >
            <div className="brief-loading-bar h-full rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600" />
          </div>
          <p className="text-xs font-medium text-slate-500">
            Keeping confirmed requirements grounded in client evidence. Your client&apos;s words stay the source.
          </p>
        </div>
      </div>
    </section>
  );
}

export default LoadingState;
