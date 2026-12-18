import { useEffect, useState } from 'react';
import '../styles/loadingState.css';
import { ShieldIcon } from './StatusIcons.jsx';
import {
  ANALYSIS_STAGES,
  MILESTONE_SCHEDULE_MS,
  advancePendingProgress,
  completeProgressState,
  createInitialProgressState,
  failProgressState,
  getActiveStageIndex,
  getProgressMicrocopy,
  getStageStatus,
  markExtendedWait,
} from '../utils/loadingProgress.js';

function CheckmarkIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function LoadingState({
  message = "Making sense of your client's request",
  inputMode = 'single',
  isComplete = false,
  hasError = false,
  runId = 0,
}) {
  const [progress, setProgress] = useState(() => createInitialProgressState(inputMode));

  // Reset to 10% and schedule honest pending milestones up to 80% for each analysis run.
  useEffect(() => {
    setProgress(createInitialProgressState(inputMode));

    const timers = MILESTONE_SCHEDULE_MS.map(({ percent, delayMs }) =>
      setTimeout(() => {
        setProgress((prev) => advancePendingProgress(prev, percent));
      }, delayMs)
    );

    const extendedTimer = setTimeout(() => {
      setProgress((prev) => markExtendedWait(prev));
    }, 6200);

    return () => {
      timers.forEach((timerId) => clearTimeout(timerId));
      clearTimeout(extendedTimer);
    };
  }, [runId, inputMode]);

  // Advance to 100% ONLY when a valid analysis response has been received.
  useEffect(() => {
    if (isComplete && !hasError) {
      setProgress((prev) => completeProgressState(prev));
    }
  }, [isComplete, hasError]);

  // Never reach 100% on error.
  useEffect(() => {
    if (hasError) {
      setProgress((prev) => failProgressState(prev));
    }
  }, [hasError]);

  const isCompleted = progress.status === 'complete' && progress.percent === 100;
  const isConversation = inputMode === 'conversation';
  const activeStageIndex = getActiveStageIndex(progress.percent, progress.status);
  const currentStage =
    activeStageIndex < ANALYSIS_STAGES.length
      ? ANALYSIS_STAGES[activeStageIndex]
      : ANALYSIS_STAGES[ANALYSIS_STAGES.length - 1];
  const microcopy = getProgressMicrocopy(progress);
  const completedConnectorPercent = isCompleted
    ? 100
    : Math.min(100, Math.round((activeStageIndex / (ANALYSIS_STAGES.length - 1)) * 100));

  return (
    <section
      role="status"
      aria-live="polite"
      aria-labelledby="analysis-loading-heading"
      className="relative w-full max-w-[700px] overflow-hidden rounded-[26px] border border-indigo-200/80 bg-white/95 p-5 shadow-xl shadow-indigo-950/[0.06] sm:p-8"
    >
      {/* Subtle background depth aura */}
      <div
        aria-hidden="true"
        className="brief-loading-aura pointer-events-none absolute -top-24 left-1/2 h-56 w-96 -translate-x-1/2 rounded-full bg-gradient-to-tr from-indigo-200/35 via-violet-200/30 to-purple-200/25 blur-3xl"
      />

      {/* Subtle top-center ambient accent */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-12 -top-px h-px bg-gradient-to-r from-transparent ${
          isCompleted ? 'via-emerald-400/80' : 'via-indigo-400/70'
        } to-transparent transition-colors duration-500`}
      />

      <div className="relative z-10 flex flex-col items-center text-center">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors duration-300 ${
            isCompleted
              ? 'border-emerald-200/90 bg-emerald-50/80 text-emerald-700'
              : 'border-indigo-200/80 bg-indigo-50/70 text-indigo-700'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isCompleted ? 'bg-emerald-500' : 'bg-violet-600'
            }`}
            aria-hidden="true"
          />
          {isCompleted
            ? 'Analysis Complete'
            : isConversation
              ? 'BriefReady Conversation Analysis'
              : 'BriefReady Analysis'}
        </span>

        {/* A. Central Animated Shield / Completion Checkmark */}
        <div className="relative mt-5 flex h-20 w-20 items-center justify-center">
          <div
            aria-hidden="true"
            className={`brief-loading-pulse absolute inset-0 rounded-full blur-md transition-colors duration-500 ${
              isCompleted
                ? 'bg-gradient-to-tr from-emerald-400/35 via-teal-400/30 to-indigo-400/20'
                : 'bg-gradient-to-tr from-indigo-400/25 via-violet-400/25 to-purple-400/20'
            }`}
          />
          <div
            aria-hidden="true"
            className={`absolute inset-1 rounded-full border transition-colors duration-500 ${
              isCompleted
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-indigo-100 bg-indigo-50/50'
            }`}
          />
          {!isCompleted ? (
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
          ) : (
            <svg aria-hidden="true" viewBox="0 0 80 80" className="absolute inset-0 h-20 w-20">
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                stroke="#10B981"
                strokeWidth="3"
                strokeOpacity="0.85"
              />
            </svg>
          )}
          <span
            className={`relative z-10 flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md transition-all duration-300 ${
              isCompleted
                ? 'brief-loading-complete-pop bg-gradient-to-br from-emerald-500 via-teal-500 to-emerald-600 shadow-emerald-500/30'
                : 'bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-600 shadow-indigo-500/25'
            }`}
          >
            {isCompleted ? (
              <CheckmarkIcon className="h-5 w-5" />
            ) : (
              <ShieldIcon className="h-5 w-5" />
            )}
          </span>
        </div>

        {/* B & C. Headline & Dynamic Stage Microcopy */}
        <h1
          id="analysis-loading-heading"
          className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-[2rem] sm:leading-tight"
        >
          {isCompleted ? 'Your project brief is ready' : message}
        </h1>
        <p
          data-testid="analysis-stage-microcopy"
          className="mt-2 min-h-[1.5rem] max-w-lg text-sm leading-relaxed text-slate-600"
        >
          {microcopy}
        </p>

        {/* D. Prominent Tabular Percentage + Gradient Shimmer Progress Bar */}
        <div className="mt-5 w-full max-w-lg space-y-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-slate-600">
              {isCompleted
                ? 'All 4 stages verified'
                : `Stage ${currentStage.number} of 0${ANALYSIS_STAGES.length} · ${
                    isConversation && currentStage.conversationTitle
                      ? currentStage.conversationTitle
                      : currentStage.title
                  }`}
            </span>
            <span
              data-testid="analysis-progress-percent"
              className={`text-base font-bold tabular-nums tracking-tight sm:text-lg ${
                isCompleted ? 'text-emerald-600' : 'text-indigo-700'
              }`}
            >
              {progress.percent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Analysis progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            className="h-2.5 w-full overflow-hidden rounded-full bg-indigo-100/90 p-0.5"
          >
            <div
              style={{ width: `${progress.percent}%` }}
              className={`relative h-full overflow-hidden rounded-full transition-[width] duration-500 ease-out ${
                isCompleted
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600'
                  : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600'
              }`}
            >
              {!isCompleted ? (
                <span
                  aria-hidden="true"
                  className="brief-loading-shimmer absolute inset-y-0 left-0 w-1/2"
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* E. Four-Stage Interactive Timeline */}
        <div className="mt-6 w-full border-y border-slate-100 py-5">
          <ol className="relative grid grid-cols-1 gap-3.5 text-left sm:grid-cols-4 sm:gap-3 sm:text-center">
            {/* Connecting horizontal track + active fill on sm+ */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[12%] right-[12%] top-3.5 hidden h-0.5 overflow-hidden rounded-full bg-indigo-100 sm:block"
            >
              <div
                style={{ width: `${completedConnectorPercent}%` }}
                className={`h-full transition-[width] duration-500 ease-out ${
                  isCompleted ? 'bg-emerald-400' : 'bg-indigo-500'
                }`}
              />
            </div>

            {ANALYSIS_STAGES.map((stage, index) => {
              const stageStatus = getStageStatus(index, progress.percent, progress.status);
              const stageTitle =
                isConversation && stage.conversationTitle ? stage.conversationTitle : stage.title;
              const stageDescription =
                isConversation && stage.conversationDescription
                  ? stage.conversationDescription
                  : stage.description;

              return (
                <li
                  key={stage.number}
                  data-stage-status={stageStatus}
                  className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:gap-2"
                >
                  <span
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums transition-all duration-300 ${
                      stageStatus === 'completed'
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs shadow-emerald-500/25'
                        : stageStatus === 'active'
                          ? 'brief-loading-node-pulse border-indigo-600 bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                          : 'border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    {stageStatus === 'completed' ? (
                      <CheckmarkIcon className="h-3.5 w-3.5" />
                    ) : (
                      stage.number
                    )}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold transition-colors duration-300 ${
                        stageStatus === 'upcoming' ? 'text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      <span className="sm:hidden">{stageTitle}</span>
                      <span className="hidden sm:inline">
                        {isConversation && stageStatus === 'active' ? stageTitle : stage.shortTitle}
                      </span>
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] leading-snug transition-colors duration-300 ${
                        stageStatus === 'upcoming' ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {stageDescription}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* F. Evidence Grounding Reassurance */}
        <p className="mt-4 text-xs font-medium text-slate-500">
          Keeping confirmed requirements grounded in client evidence. Your client&apos;s words stay
          the source.
        </p>
      </div>
    </section>
  );
}

export default LoadingState;
