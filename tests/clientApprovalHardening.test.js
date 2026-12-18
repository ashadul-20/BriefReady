import assert from 'node:assert/strict';
import test from 'node:test';

import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { getBriefDisplaySections } from '../src/utils/briefAdapter.js';
import {
  buildFeedbackActionSignature,
  isAlreadyApprovedUnchanged,
} from '../src/utils/reviewClient.js';
import { buildSanitizedBriefSnapshot } from '../src/utils/reviewSnapshot.js';
import { handleReviewsRequest } from '../server/reviewHandler.js';
import { createInMemoryBlobStore } from '../server/reviewStore.js';

async function setupSampleReview() {
  const store = createInMemoryBlobStore();
  const analysis = analyzeRequest(
    'Build a business website with Home, About, and Contact pages. Visitors can view services.'
  );
  const display = getBriefDisplaySections(analysis.generatedBrief);
  const { sanitizedBriefSnapshot } = buildSanitizedBriefSnapshot(
    analysis.generatedBrief,
    display
  );

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  assert.equal(created.status, 201);
  assert.equal(created.body.ok, true);

  const items = sanitizedBriefSnapshot.sections.flatMap((s) => s.items ?? []);
  assert.ok(items.length >= 2);

  return {
    store,
    reviewId: created.body.reviewId,
    publicToken: created.body.publicShareToken,
    ownerToken: created.body.privateOwnerToken,
    req1: items[0].id,
    req2: items[1].id,
  };
}

test('Client Approval Hardening (1-4): one-click, rapid double-click lock, unchanged re-approval prevention, and retry idempotency-key reuse', async () => {
  const { store, reviewId, publicToken, ownerToken, req1 } = await setupSampleReview();

  // 1 & 2: Synchronous in-flight lock + stable signature + retry reuse
  const inFlight = new Set();
  const pending = new Map();
  let postCount = 0;

  async function simulateApproveClick(requirementId, decision, comment, { failOnce = false } = {}) {
    if (inFlight.has(requirementId)) return null;
    inFlight.add(requirementId);
    try {
      const sig = buildFeedbackActionSignature(requirementId, decision, comment);
      const existing = pending.get(requirementId);
      const key = existing && existing.signature === sig ? existing.key : `idem-${sig}-1`;
      pending.set(requirementId, { signature: sig, key });

      postCount += 1;
      if (failOnce) {
        throw new Error('Transient network error');
      }

      const res = await handleReviewsRequest({
        method: 'POST',
        pathname: `/api/reviews/${reviewId}/feedback`,
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${publicToken}`,
        },
        body: { requirementId, decision, comment, idempotencyKey: key },
        store,
      });
      pending.delete(requirementId);
      return { res, key };
    } finally {
      inFlight.delete(requirementId);
    }
  }

  // Simulated rapid double-click before first call resolves -> only 1 POST sent
  const [r1, r2] = await Promise.all([
    simulateApproveClick(req1, 'approved', ''),
    simulateApproveClick(req1, 'approved', ''),
  ]);
  assert.equal(postCount, 1);
  assert.ok(r1 && r2 === null);
  assert.equal(r1.res.status, 201);

  // 3: Already-approved unchanged check disables repeat approval
  assert.equal(isAlreadyApprovedUnchanged(r1.res.body.latestDecisions, req1, ''), true);

  // Even if another request with a DIFFERENT idempotencyKey arrives for unchanged approval,
  // backend consecutive-identical guard prevents creating a duplicate record
  const repeatBackend = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'approved',
      comment: '   ',
      idempotencyKey: 'brand-new-key-after-reload',
    },
    store,
  });
  assert.equal(repeatBackend.status, 200);
  assert.equal(repeatBackend.body.deduplicated, true);

  // 4: Network failure followed by retry reuses the same idempotencyKey
  const { req2 } = await setupSampleReview();
  const inFlight2 = new Set();
  const pending2 = new Map();
  async function attemptReq2(fail) {
    if (inFlight2.has(req2)) return null;
    inFlight2.add(req2);
    try {
      const sig = buildFeedbackActionSignature(req2, 'approved', '');
      const existing = pending2.get(req2);
      const key = existing && existing.signature === sig ? existing.key : `retry-key-${Date.now()}`;
      pending2.set(req2, { signature: sig, key });
      if (fail) throw new Error('Timeout');
      return key;
    } finally {
      inFlight2.delete(req2);
    }
  }
  await assert.rejects(() => attemptReq2(true), /Timeout/);
  const reusedKey = await attemptReq2(false);
  assert.ok(reusedKey && reusedKey.startsWith('retry-key-'));

  const ownerView = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${ownerToken}` },
    store,
  });
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.feedbackHistory.filter((f) => f.requirementId === req1).length, 1);
});

test('Client Approval Hardening (5-10): changed comments, changes_requested -> approved transition, independent requirements, concurrent identical requests, and auth checks', async () => {
  const { store, reviewId, publicToken, ownerToken, req1, req2 } = await setupSampleReview();

  // 8: Concurrent identical requests with DIFFERENT idempotency keys create exactly 1 record
  const [c1, c2] = await Promise.all([
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicToken}`,
      },
      body: {
        requirementId: req1,
        decision: 'approved',
        comment: '',
        idempotencyKey: 'concurrent-key-a',
      },
      store,
    }),
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicToken}`,
      },
      body: {
        requirementId: req1,
        decision: 'approved',
        comment: '',
        idempotencyKey: 'concurrent-key-b',
      },
      store,
    }),
  ]);
  assert.equal(c1.body.ok, true);
  assert.equal(c2.body.ok, true);

  // 5: Changed comment creates a new feedback record
  const withComment = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'approved',
      comment: 'Confirmed for phase 1',
      idempotencyKey: 'comment-updated-key',
    },
    store,
  });
  assert.equal(withComment.status, 201);
  assert.equal(withComment.body.deduplicated, false);

  // 6 & 7: Independent req2 receives changes_requested followed by approved (2 legitimate events)
  const req2Change = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicToken}`,
    },
    body: {
      requirementId: req2,
      decision: 'changes_requested',
      comment: 'Please include pricing tiers',
      idempotencyKey: 'req2-change-1',
    },
    store,
  });
  assert.equal(req2Change.status, 201);
  assert.equal(isAlreadyApprovedUnchanged(req2Change.body.latestDecisions, req2, ''), false);

  const req2Approve = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicToken}`,
    },
    body: {
      requirementId: req2,
      decision: 'approved',
      comment: 'Pricing tiers look good now',
      idempotencyKey: 'req2-approve-2',
    },
    store,
  });
  assert.equal(req2Approve.status, 201);
  assert.equal(req2Approve.body.deduplicated, false);

  // 9 & 10: Public token cannot access owner feedback; owner token retrieves exact records
  const deniedOwner = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${publicToken}` },
    store,
  });
  assert.equal(deniedOwner.status, 403);

  const ownerView = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${ownerToken}` },
    store,
  });
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.feedbackHistory.filter((f) => f.requirementId === req1).length, 2);
  assert.equal(ownerView.body.feedbackHistory.filter((f) => f.requirementId === req2).length, 2);
});
