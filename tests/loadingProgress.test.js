import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANALYSIS_STAGES,
  COMPLETION_HOLD_MS,
  COMPLETION_HOLD_REDUCED_MOTION_MS,
  MILESTONE_SCHEDULE_MS,
  PENDING_MILESTONES,
  advancePendingProgress,
  completeProgressState,
  createInitialProgressState,
  failProgressState,
  getActiveStageIndex,
  getProgressMicrocopy,
  getStageStatus,
  markExtendedWait,
} from '../src/utils/loadingProgress.js';

test('loadingProgress initializes at 10% in pending status with stage 0 active', () => {
  const state = createInitialProgressState('single');
  assert.equal(state.percent, 10);
  assert.equal(state.status, 'pending');
  assert.equal(state.inputMode, 'single');
  assert.equal(getActiveStageIndex(state.percent, state.status), 0);
  assert.equal(getStageStatus(0, state.percent, state.status), 'active');
  assert.equal(getStageStatus(1, state.percent, state.status), 'upcoming');
  assert.equal(getStageStatus(2, state.percent, state.status), 'upcoming');
  assert.equal(getStageStatus(3, state.percent, state.status), 'upcoming');
});

test('loadingProgress advances monotonically through 10 -> 20 -> 40 -> 60 -> 80', () => {
  let state = createInitialProgressState('single');
  const observed = [state.percent];
  for (const milestone of PENDING_MILESTONES.slice(1)) {
    state = advancePendingProgress(state, milestone);
    observed.push(state.percent);
  }
  assert.deepEqual(observed, [10, 20, 40, 60, 80]);

  // Attempting to regress to an earlier milestone must not decrease percent.
  const regressed = advancePendingProgress(state, 40);
  assert.equal(regressed.percent, 80);
});

test('loadingProgress never exceeds 80% while request is pending', () => {
  let state = createInitialProgressState('single');
  state = advancePendingProgress(state, 99);
  assert.equal(state.percent, 80);
  state = advancePendingProgress(state, 100);
  assert.equal(state.percent, 80);
  state = markExtendedWait(state);
  assert.equal(state.percent, 80);
  assert.equal(state.status, 'pending');
  assert.equal(state.extendedWait, true);
});

test('loadingProgress transitions to 100% only upon valid completion and marks all stages completed', () => {
  let state = createInitialProgressState('single');
  state = advancePendingProgress(state, 60);
  state = completeProgressState(state);

  assert.equal(state.percent, 100);
  assert.equal(state.status, 'complete');
  assert.equal(getActiveStageIndex(state.percent, state.status), ANALYSIS_STAGES.length);
  for (let i = 0; i < ANALYSIS_STAGES.length; i += 1) {
    assert.equal(getStageStatus(i, state.percent, state.status), 'completed');
  }
});

test('loadingProgress supports fast response completion directly from 10% without artificial long delay', () => {
  const initial = createInitialProgressState('single');
  const completed = completeProgressState(initial);
  assert.equal(completed.percent, 100);
  assert.equal(completed.status, 'complete');
  assert.ok(COMPLETION_HOLD_MS <= 600);
  assert.ok(COMPLETION_HOLD_REDUCED_MOTION_MS <= 150);
  assert.ok(MILESTONE_SCHEDULE_MS.every((item) => item.percent <= 80));
});

test('loadingProgress never reaches 100% on error and cannot be completed after failure', () => {
  let state = createInitialProgressState('single');
  state = advancePendingProgress(state, 40);
  state = failProgressState(state);

  assert.equal(state.status, 'error');
  assert.equal(state.percent, 40);
  assert.notEqual(state.percent, 100);

  const afterCompleteAttempt = completeProgressState(state);
  assert.equal(afterCompleteAttempt.status, 'error');
  assert.equal(afterCompleteAttempt.percent, 40);
});

test('loadingProgress resets cleanly to 10% for retry or new analysis', () => {
  let state = createInitialProgressState('single');
  state = advancePendingProgress(state, 80);
  state = failProgressState(state);
  assert.equal(state.status, 'error');

  const retried = createInitialProgressState('single');
  assert.equal(retried.percent, 10);
  assert.equal(retried.status, 'pending');
  assert.equal(retried.extendedWait, false);
});

test('loadingProgress maps stages accurately across milestones', () => {
  assert.equal(getActiveStageIndex(10, 'pending'), 0);
  assert.equal(getActiveStageIndex(20, 'pending'), 0);
  assert.equal(getActiveStageIndex(40, 'pending'), 1);
  assert.equal(getActiveStageIndex(60, 'pending'), 2);
  assert.equal(getActiveStageIndex(80, 'pending'), 3);
  assert.equal(getActiveStageIndex(100, 'complete'), 4);
});

test('loadingProgress provides distinct mode-aware microcopy for single vs conversation and extended wait', () => {
  const single10 = getProgressMicrocopy(createInitialProgressState('single'));
  const conv10 = getProgressMicrocopy(createInitialProgressState('conversation'));
  assert.notEqual(single10, conv10);
  assert.match(conv10, /conversation|speaker/i);

  const singleExtended = getProgressMicrocopy(
    markExtendedWait(advancePendingProgress(createInitialProgressState('single'), 80))
  );
  const single80 = getProgressMicrocopy(
    advancePendingProgress(createInitialProgressState('single'), 80)
  );
  assert.notEqual(singleExtended, single80);
});

test('loadingState.css supports prefers-reduced-motion and LoadingState.jsx cleans up timers on unmount', () => {
  const cssPath = path.resolve('src/styles/loadingState.css');
  const jsxPath = path.resolve('src/components/LoadingState.jsx');
  const css = fs.readFileSync(cssPath, 'utf8');
  const jsx = fs.readFileSync(jsxPath, 'utf8');

  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.match(css, /animation:\s*none/);
  assert.match(jsx, /clearTimeout/);
  assert.match(jsx, /role="progressbar"/);
  assert.match(jsx, /aria-valuenow=\{progress\.percent\}/);
});
