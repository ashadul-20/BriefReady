import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { serializeConversationMessages } from '../src/analysis/conversationThread.js';
import { getBriefDisplaySections } from '../src/utils/briefAdapter.js';
import {
  buildPublicReviewUrl,
  loadStoredOwnerReviews,
  parseClientReviewLocation,
  saveStoredOwnerReview,
} from '../src/utils/reviewClient.js';
import {
  MAX_FEEDBACK_COMMENT_LENGTH,
  MAX_REVIEW_REQUIREMENTS,
  MAX_REVIEW_SNAPSHOT_BYTES,
  buildSanitizedBriefSnapshot,
} from '../src/utils/reviewSnapshot.js';
import { handleReviewsRequest } from '../server/reviewHandler.js';
import {
  createInMemoryBlobStore,
  hashToken,
  resolveReviewsStoreName,
} from '../server/reviewStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeSampleSnapshot() {
  const messages = [
    {
      id: 'm1',
      speaker: 'client',
      timestamp: 'Mar 10',
      text: 'I need a photography portfolio website with a gallery and contact form.',
    },
    {
      id: 'm2',
      speaker: 'developer',
      timestamp: 'Mar 10',
      text: 'INTERNAL SECRET NOTE: Margin estimate is 40 hours.',
    },
  ];
  const { canonicalTranscript, messageSpans } = serializeConversationMessages(messages);
  const analysis = analyzeRequest(canonicalTranscript, {
    conversationMeta: { inputMode: 'conversation', messageSpans },
  });
  const displaySections = getBriefDisplaySections(analysis.generatedBrief);
  const built = buildSanitizedBriefSnapshot(analysis.generatedBrief, displaySections);
  return { analysis, ...built };
}

test('1-3 & 8-9: review creation, 256-bit tokens, SHA-256 hashing, allowlist snapshot, and no conversation leakage', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot, requirementIds } = makeSampleSnapshot();

  const res = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.ok, true);
  assert.ok(res.body.reviewId.startsWith('rev_'));
  assert.ok(res.body.publicShareToken.startsWith('br_pub_'));
  assert.ok(res.body.privateOwnerToken.startsWith('br_own_'));
  assert.notEqual(res.body.publicShareToken, res.body.privateOwnerToken);
  assert.ok(res.body.publicShareToken.length >= 45);
  assert.ok(res.body.privateOwnerToken.length >= 45);

  // Verify plaintext tokens are NEVER stored in Blobs
  const storedReview = await store.get(`reviews/${res.body.reviewId}`, { type: 'json' });
  assert.equal(storedReview.shareTokenHash, hashToken(res.body.publicShareToken));
  assert.equal(storedReview.ownerTokenHash, hashToken(res.body.privateOwnerToken));
  const serializedStored = JSON.stringify(storedReview);
  assert.equal(serializedStored.includes(res.body.publicShareToken), false);
  assert.equal(serializedStored.includes(res.body.privateOwnerToken), false);
  assert.equal(serializedStored.includes('INTERNAL SECRET NOTE'), false);
  assert.equal(serializedStored.includes('rawRequest'), false);
  assert.equal(serializedStored.includes('sourceFindingIds'), false);
  assert.equal(serializedStored.includes('evidence'), false);
  assert.equal(storedReview.requirementIds.length, requirementIds.length);
});

test('4-7: public share token reads sanitized brief without account, cannot read owner feedback history, and invalid tokens fail', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot } = makeSampleSnapshot();

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  const { reviewId, publicShareToken, privateOwnerToken } = created.body;

  // URL fragment helper keeps token out of query string
  const shareUrl = buildPublicReviewUrl(reviewId, publicShareToken, 'https://briefready2021.netlify.app');
  assert.ok(shareUrl.includes(`?review=${reviewId}#token=`));
  const parsed = parseClientReviewLocation({
    search: `?review=${reviewId}`,
    hash: `#token=${publicShareToken}`,
  });
  assert.deepEqual(parsed, { reviewId, token: publicShareToken });

  // 7. Public token can retrieve shared brief without account
  const publicGet = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}`,
    headers: { authorization: `Bearer ${publicShareToken}` },
    store,
  });
  assert.equal(publicGet.status, 200);
  assert.equal(publicGet.body.review.reviewId, reviewId);
  assert.equal(JSON.stringify(publicGet.body).includes('ownerTokenHash'), false);
  assert.equal(JSON.stringify(publicGet.body).includes('INTERNAL SECRET NOTE'), false);

  // 4. Public token CANNOT access private owner feedback endpoint
  const publicOnOwnerRoute = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${publicShareToken}` },
    store,
  });
  assert.equal(publicOnOwnerRoute.status, 403);
  assert.equal(publicOnOwnerRoute.body.code, 'OWNER_TOKEN_REQUIRED');

  // 5. Owner token CAN retrieve feedback
  const ownerGet = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store,
  });
  assert.equal(ownerGet.status, 200);
  assert.ok(Array.isArray(ownerGet.body.feedbackHistory));

  // 6. Invalid tokens rejected
  const invalidGet = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}`,
    headers: { authorization: 'Bearer br_pub_invalid_token_123456' },
    store,
  });
  assert.equal(invalidGet.status, 403);
});

test('10-17: approvals, change requests, validation, idempotency, simultaneous writes, and append-only history', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot, requirementIds } = makeSampleSnapshot();

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  const { reviewId, publicShareToken, privateOwnerToken } = created.body;
  const req1 = requirementIds[0];
  const req2 = requirementIds[1] ?? requirementIds[0];

  // 12. Missing change-request comment rejected
  const missingComment = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: { requirementId: req1, decision: 'changes_requested', comment: '' },
    store,
  });
  assert.equal(missingComment.status, 400);
  assert.equal(missingComment.body.code, 'COMMENT_REQUIRED');

  // 13. Invalid requirement ID rejected
  const badReqId = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: { requirementId: 'non-existent-item', decision: 'approved', comment: '' },
    store,
  });
  assert.equal(badReqId.status, 400);
  assert.equal(badReqId.body.code, 'INVALID_REQUIREMENT_ID');

  // 14. Comment exceeding 2000 chars rejected
  const longComment = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'changes_requested',
      comment: 'x'.repeat(MAX_FEEDBACK_COMMENT_LENGTH + 1),
    },
    store,
  });
  assert.equal(longComment.status, 400);
  assert.equal(longComment.body.code, 'COMMENT_TOO_LONG');

  // 10 & 15. Approval + idempotent duplicate submission
  let clock = 1_700_000_000_000;
  const approve1 = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'approved',
      comment: 'Looks good.',
      idempotencyKey: 'idem-approve-1',
    },
    store,
    nowFn: () => clock,
  });
  assert.equal(approve1.status, 201);
  assert.equal(approve1.body.deduplicated, false);

  const approveDup = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'approved',
      comment: 'Looks good.',
      idempotencyKey: 'idem-approve-1',
    },
    store,
    nowFn: () => clock + 100,
  });
  assert.equal(approveDup.status, 200);
  assert.equal(approveDup.body.deduplicated, true);
  assert.equal(approveDup.body.feedback.feedbackId, approve1.body.feedback.feedbackId);

  // 11 & 17. Revise decision on req1 -> appends new event instead of overwriting
  clock += 5000;
  const revise1 = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: req1,
      decision: 'changes_requested',
      comment: 'Actually please use a 3-column grid.',
      idempotencyKey: 'idem-revise-1',
    },
    store,
    nowFn: () => clock,
  });
  assert.equal(revise1.status, 201);

  // 16. Simultaneous independent feedback submissions preserved
  clock += 5000;
  await Promise.all([
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: req2,
        decision: 'approved',
        comment: 'Confirmed.',
        idempotencyKey: 'idem-sim-1',
      },
      store,
      nowFn: () => clock + 1,
    }),
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: req1,
        decision: 'approved',
        comment: 'Grid confirmed.',
        idempotencyKey: 'idem-sim-2',
      },
      store,
      nowFn: () => clock + 2,
    }),
  ]);

  const ownerView = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store,
  });
  assert.equal(ownerView.status, 200);
  // 4 unique events (1 approve + 1 revise + 2 simultaneous; duplicate was deduplicated)
  assert.equal(ownerView.body.feedbackHistory.length, 4);
  assert.equal(ownerView.body.latestDecisions[req1].decision, 'approved');
});

test('14: oversized snapshot and >100 requirements rejected server-side', async () => {
  const store = createInMemoryBlobStore();

  const tooManyItems = Array.from({ length: MAX_REVIEW_REQUIREMENTS + 1 }, (_, i) => ({
    id: `item-${i + 1}`,
    text: `Requirement ${i + 1}`,
    status: 'confirmed',
    category: 'feature',
  }));

  const tooManyRes = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: {
      sanitizedBriefSnapshot: {
        title: 'Big Brief',
        overview: 'Too many items',
        sections: [{ id: 'functional', title: 'Functional', items: tooManyItems }],
      },
    },
    store,
  });
  assert.equal(tooManyRes.status, 400);

  const hugeRes = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: {
      sanitizedBriefSnapshot: {
        title: 'Huge Brief',
        overview: 'x'.repeat(MAX_REVIEW_SNAPSHOT_BYTES + 100),
        sections: [
          {
            id: 'functional',
            title: 'Functional',
            items: [{ id: 'item-1', text: 'Gallery', status: 'confirmed' }],
          },
        ],
      },
    },
    store,
  });
  assert.equal(hugeRes.status, 400);
});

test('18: expired review links are rejected after 30 days', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot } = makeSampleSnapshot();
  const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
    nowFn: () => t0,
  });

  const thirtyOneDaysLater = t0 + 31 * 24 * 60 * 60 * 1000;
  const expiredGet = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${created.body.reviewId}`,
    headers: { authorization: `Bearer ${created.body.publicShareToken}` },
    store,
    nowFn: () => thirtyOneDaysLater,
  });

  assert.equal(expiredGet.status, 410);
  assert.equal(expiredGet.body.code, 'REVIEW_EXPIRED');
});

test('19-22: analysis immutability, owner workspace restoration, storage error handling, and preview isolation', async () => {
  const { analysis, sanitizedBriefSnapshot } = makeSampleSnapshot();
  const beforeTitle = analysis.generatedBrief.title;
  const beforeConfirmedCount = analysis.firewall.acceptedConfirmed.length;

  // 21. Developer workspace persistence restores owner access
  const memStorage = createMemoryStorage();
  saveStoredOwnerReview(
    {
      reviewId: 'rev_test-123',
      projectTitle: 'Portfolio Website',
      createdAt: '2026-03-10T10:00:00.000Z',
      expiresAt: '2026-04-09T10:00:00.000Z',
      privateOwnerToken: 'br_own_secret_abc',
      shareUrl: 'https://briefready2021.netlify.app/?review=rev_test-123#token=br_pub_xyz',
    },
    memStorage
  );
  const restored = loadStoredOwnerReviews(memStorage);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].privateOwnerToken, 'br_own_secret_abc');

  // 20. Original analysis object remains completely untouched
  assert.equal(analysis.generatedBrief.title, beforeTitle);
  assert.equal(analysis.firewall.acceptedConfirmed.length, beforeConfirmedCount);
  assert.ok(sanitizedBriefSnapshot.sections.length > 0);

  // 22. Storage failure produces clean 500 without leaking internal stack
  const failingStore = {
    async get() {
      throw new Error('ECONNREFUSED secret-internal-host');
    },
    async setJSON() {
      throw new Error('ECONNREFUSED secret-internal-host');
    },
    async list() {
      throw new Error('ECONNREFUSED secret-internal-host');
    },
  };
  const errRes = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store: failingStore,
    logger: { error: () => {} },
  });
  assert.equal(errRes.status, 500);
  assert.equal(errRes.body.code, 'REVIEW_STORAGE_ERROR');
  assert.equal(JSON.stringify(errRes.body).includes('secret-internal-host'), false);

  // Deploy-preview isolation
  assert.equal(
    resolveReviewsStoreName({ deploy: { context: 'deploy-preview' } }),
    'briefready-client-reviews-deploy-preview'
  );
  assert.equal(
    resolveReviewsStoreName({ deploy: { context: 'production' } }),
    'briefready-client-reviews'
  );
});

test('Resilience: incomplete review creation (failure after write 1 or 2) cannot become publicly active', async () => {
  const { sanitizedBriefSnapshot } = makeSampleSnapshot();

  for (const failOnWriteNumber of [2, 3, 4]) {
    const baseStore = createInMemoryBlobStore();
    let writeCount = 0;
    const flakyStore = {
      get: (k, opts) => baseStore.get(k, opts),
      list: (opts) => baseStore.list(opts),
      async setJSON(k, v, opts) {
        writeCount += 1;
        if (writeCount === failOnWriteNumber) {
          throw new Error(`Simulated failure on write #${failOnWriteNumber}`);
        }
        return baseStore.setJSON(k, v, opts);
      },
    };

    const createRes = await handleReviewsRequest({
      method: 'POST',
      pathname: '/api/reviews',
      headers: { 'content-type': 'application/json' },
      body: { sanitizedBriefSnapshot },
      store: flakyStore,
      logger: { error: () => {} },
    });

    assert.equal(createRes.status, 500);

    // Verify any partial review left in Blobs is NOT active and cannot be accessed
    const listed = await baseStore.list({ prefix: 'reviews/' });
    assert.equal(listed.blobs.length, 1);
    const partialReview = await baseStore.get(listed.blobs[0].key, { type: 'json' });
    assert.equal(partialReview.reviewStatus, 'creating');

    const getRes = await handleReviewsRequest({
      method: 'GET',
      pathname: `/api/reviews/${partialReview.reviewId}`,
      headers: { authorization: 'Bearer br_pub_any_token_1234567890' },
      store: baseStore,
    });
    assert.ok(getRes.status === 403 || getRes.status === 409);
  }
});

test('Resilience: failed feedback write after idempotency claim fails loudly and recovers cleanly on retry without duplicating', async () => {
  const baseStore = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot, requirementIds } = makeSampleSnapshot();

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store: baseStore,
  });

  const { reviewId, publicShareToken, privateOwnerToken } = created.body;
  const reqId = requirementIds[0];

  // Simulate crash right after idempotency claim before feedback record is written
  const failOnFeedbackWriteStore = {
    get: (k, opts) => baseStore.get(k, opts),
    list: (opts) => baseStore.list(opts),
    async setJSON(k, v, opts) {
      if (k.startsWith('feedback/')) {
        throw new Error('Simulated Blob failure writing feedback record');
      }
      return baseStore.setJSON(k, v, opts);
    },
  };

  const failedSubmit = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: reqId,
      decision: 'approved',
      comment: 'First attempt',
      idempotencyKey: 'retry-idem-key-1',
    },
    store: failOnFeedbackWriteStore,
    logger: { error: () => {} },
  });
  // Must NOT silently report success when feedback record was not written!
  assert.equal(failedSubmit.status, 500);

  // Retry with same idempotencyKey when store recovers -> completes the missing feedback write
  const recoveredSubmit = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: reqId,
      decision: 'approved',
      comment: 'First attempt',
      idempotencyKey: 'retry-idem-key-1',
    },
    store: baseStore,
  });
  assert.equal(recoveredSubmit.status, 201);
  assert.equal(recoveredSubmit.body.deduplicated, false);

  // Second retry -> deduplicated, still only 1 feedback record stored
  const dupSubmit = await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${publicShareToken}`,
    },
    body: {
      requirementId: reqId,
      decision: 'approved',
      comment: 'First attempt',
      idempotencyKey: 'retry-idem-key-1',
    },
    store: baseStore,
  });
  assert.equal(dupSubmit.status, 200);
  assert.equal(dupSubmit.body.deduplicated, true);

  const ownerView = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store: baseStore,
  });
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.feedbackHistory.length, 1);
});

test('Resilience: same-millisecond concurrent feedback submissions preserve all records deterministically', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot, requirementIds } = makeSampleSnapshot();

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  const { reviewId, publicShareToken, privateOwnerToken } = created.body;
  const sameMs = 1_750_000_000_000;

  await Promise.all([
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: requirementIds[0],
        decision: 'approved',
        comment: 'Client A',
        idempotencyKey: 'client-a-same-ms',
      },
      store,
      nowFn: () => sameMs,
    }),
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: requirementIds[0],
        decision: 'changes_requested',
        comment: 'Client B revision',
        idempotencyKey: 'client-b-same-ms',
      },
      store,
      nowFn: () => sameMs,
    }),
  ]);

  const ownerView1 = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store,
  });
  const ownerView2 = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store,
  });

  assert.equal(ownerView1.body.feedbackHistory.length, 2);
  assert.deepEqual(
    ownerView1.body.feedbackHistory.map((f) => f.feedbackId),
    ownerView2.body.feedbackHistory.map((f) => f.feedbackId)
  );
});

test('Resilience: two simultaneous submissions with the same idempotencyKey produce exactly one feedback event', async () => {
  const store = createInMemoryBlobStore();
  const { sanitizedBriefSnapshot, requirementIds } = makeSampleSnapshot();

  const created = await handleReviewsRequest({
    method: 'POST',
    pathname: '/api/reviews',
    headers: { 'content-type': 'application/json' },
    body: { sanitizedBriefSnapshot },
    store,
  });

  const { reviewId, publicShareToken, privateOwnerToken } = created.body;
  const reqId = requirementIds[0];

  const [resA, resB] = await Promise.all([
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: reqId,
        decision: 'approved',
        comment: 'Double click test',
        idempotencyKey: 'simultaneous-same-key-1',
      },
      store,
    }),
    handleReviewsRequest({
      method: 'POST',
      pathname: `/api/reviews/${reviewId}/feedback`,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${publicShareToken}`,
      },
      body: {
        requirementId: reqId,
        decision: 'approved',
        comment: 'Double click test',
        idempotencyKey: 'simultaneous-same-key-1',
      },
      store,
    }),
  ]);

  assert.equal(resA.body.ok, true);
  assert.equal(resB.body.ok, true);
  assert.equal(resA.body.feedback.feedbackId, resB.body.feedback.feedbackId);
  assert.deepEqual(
    [resA.status, resB.status].sort((a, b) => a - b),
    [200, 201]
  );

  const ownerView = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${reviewId}/feedback`,
    headers: { authorization: `Bearer ${privateOwnerToken}` },
    store,
  });
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.feedbackHistory.length, 1);
});
