/**
 * Pure, deterministic progress controller for BriefReady's live analysis screen.
 *
 * Guarantees:
 * - Starts at 10%
 * - Advances monotonically through 20%, 40%, 60%, 80% while pending
 * - Never exceeds 80% while an analysis request is still pending
 * - Only reaches 100% when explicitly completed by a valid analysis response
 * - Never reaches 100% on error
 */

export const PROGRESS_MILESTONES = [10, 20, 40, 60, 80, 100];
export const PENDING_MILESTONES = [10, 20, 40, 60, 80];

/**
 * Cumulative delays (ms from analysis start) for pending milestones.
 */
export const MILESTONE_SCHEDULE_MS = [
  { percent: 20, delayMs: 450 },
  { percent: 40, delayMs: 1100 },
  { percent: 60, delayMs: 2100 },
  { percent: 80, delayMs: 3400 },
];

export const COMPLETION_HOLD_MS = 480;
export const COMPLETION_HOLD_REDUCED_MOTION_MS = 120;

export const ANALYSIS_STAGES = [
  {
    number: '01',
    title: 'Reading Client Request',
    conversationTitle: 'Reading Conversation',
    shortTitle: 'Reading',
    description: 'Understanding the original client message.',
    conversationDescription: 'Ordering turns and attributing speakers.',
  },
  {
    number: '02',
    title: 'Extracting Requirements',
    conversationTitle: 'Reconciling Decisions',
    shortTitle: 'Extracting',
    description: 'Identifying requested features, responsibilities and decisions.',
    conversationDescription: 'Tracking revisions, contradictions and decisions.',
  },
  {
    number: '03',
    title: 'Verifying Source Evidence',
    conversationTitle: 'Verifying Evidence',
    shortTitle: 'Verifying',
    description: 'Checking client wording and applying the Assumption Firewall.',
    conversationDescription: 'Checking speaker quotations through the Assumption Firewall.',
  },
  {
    number: '04',
    title: 'Preparing Project Brief',
    conversationTitle: 'Preparing Project Brief',
    shortTitle: 'Preparing',
    description: 'Organizing findings and clarification questions.',
    conversationDescription: 'Organizing findings and clarification questions.',
  },
];

const SINGLE_COPY_BY_MILESTONE = {
  10: 'Reading your client request and preserving exact wording...',
  20: 'Splitting clauses and identifying key actors & actions...',
  40: 'Extracting confirmed, unclear, and excluded requirements...',
  60: 'Running Assumption Firewall & verifying source quotations...',
  80: 'Structuring Project Brief & prioritizing clarification questions...',
  100: 'Analysis complete — your evidence-linked brief is ready.',
};

const CONVERSATION_COPY_BY_MILESTONE = {
  10: 'Reading multi-message conversation thread and speaker turns...',
  20: 'Tracking client decisions, developer replies, and revisions...',
  40: 'Reconciling updated decisions and superseded requirements...',
  60: 'Running Assumption Firewall & verifying speaker-attributed evidence...',
  80: 'Structuring Project Brief & prioritizing clarification questions...',
  100: 'Conversation analysis complete — your evidence-linked brief is ready.',
};

const EXTENDED_WAIT_COPY = {
  single: 'Finalizing evidence offsets and checking for contradictions...',
  conversation: 'Finalizing timeline consistency and speaker-linked quotations...',
};

export function createInitialProgressState(inputMode = 'single') {
  return {
    percent: 10,
    status: 'pending', // 'pending' | 'complete' | 'error'
    inputMode: inputMode === 'conversation' ? 'conversation' : 'single',
    extendedWait: false,
  };
}

/**
 * Advance to a pending milestone (capped strictly at 80% and monotonic).
 */
export function advancePendingProgress(state, targetPercent) {
  if (!state || state.status !== 'pending') {
    return state;
  }
  const capped = Math.min(80, Math.max(10, Number(targetPercent) || 10));
  const nextPercent = Math.max(state.percent, capped);
  return {
    ...state,
    percent: nextPercent,
  };
}

/**
 * Mark progress as extended wait while still pending at 80%.
 */
export function markExtendedWait(state) {
  if (!state || state.status !== 'pending') {
    return state;
  }
  return {
    ...state,
    percent: Math.max(state.percent, 80),
    extendedWait: true,
  };
}

/**
 * Transition to 100% ONLY when a valid analysis response has arrived.
 */
export function completeProgressState(state) {
  if (!state || state.status === 'error') {
    return state;
  }
  return {
    ...state,
    percent: 100,
    status: 'complete',
    extendedWait: false,
  };
}

/**
 * Transition to error state; never reaches 100%.
 */
export function failProgressState(state) {
  if (!state) {
    return {
      percent: 10,
      status: 'error',
      inputMode: 'single',
      extendedWait: false,
    };
  }
  return {
    ...state,
    percent: Math.min(80, state.percent),
    status: 'error',
    extendedWait: false,
  };
}

/**
 * Map current percent & status to the active 0-based stage index (0..3), or 4 when complete.
 */
export function getActiveStageIndex(percent, status = 'pending') {
  if (status === 'complete' || percent >= 100) {
    return ANALYSIS_STAGES.length;
  }
  if (percent < 30) return 0;
  if (percent < 55) return 1;
  if (percent < 75) return 2;
  return 3;
}

/**
 * Return 'completed' | 'active' | 'upcoming' for a given stage index (0..3).
 */
export function getStageStatus(stageIndex, percent, status = 'pending') {
  const activeIdx = getActiveStageIndex(percent, status);
  if (stageIndex < activeIdx) return 'completed';
  if (stageIndex === activeIdx && status !== 'error') return 'active';
  return 'upcoming';
}

/**
 * Return dynamic, mode-aware microcopy for the current progress state.
 */
export function getProgressMicrocopy(state) {
  const { percent = 10, status = 'pending', inputMode = 'single', extendedWait = false } =
    state || {};

  if (status === 'error') {
    return 'Analysis interrupted before completion. Your input remains intact.';
  }

  const isConversation = inputMode === 'conversation';
  if (status === 'pending' && extendedWait && percent >= 80) {
    return isConversation ? EXTENDED_WAIT_COPY.conversation : EXTENDED_WAIT_COPY.single;
  }

  const table = isConversation ? CONVERSATION_COPY_BY_MILESTONE : SINGLE_COPY_BY_MILESTONE;
  if (percent >= 100 || status === 'complete') return table[100];
  if (percent >= 80) return table[80];
  if (percent >= 60) return table[60];
  if (percent >= 40) return table[40];
  if (percent >= 20) return table[20];
  return table[10];
}
