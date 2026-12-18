import assert from 'node:assert/strict';
import test from 'node:test';

import { analyzeRequest } from '../src/analysis/analyzeRequest.js';
import { getBriefDisplaySections } from '../src/utils/briefAdapter.js';
import {
  createClientReview,
  loadStoredOwnerReviews,
  resolveActiveReviewSelection,
  saveStoredOwnerReview,
} from '../src/utils/reviewClient.js';
import { handleReviewsRequest } from '../server/reviewHandler.js';
import { createInMemoryBlobStore } from '../server/reviewStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeMockFetch(store) {
  return async (url, opts = {}) => {
    const res = await handleReviewsRequest({
      method: opts.method || 'GET',
      pathname: url,
      headers: opts.headers || {},
      body: opts.body ? JSON.parse(opts.body) : null,
      store,
    });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      json: async () => res.body,
    };
  };
}

test('Review Version Management (1-13): separate Business Website and PeakFit reviews stay independent, selectable, and non-superseding across projects, with same-project versioning and retry idempotency', async () => {
  const store = createInMemoryBlobStore();
  const storage = createMemoryStorage();
  const fetchFn = makeMockFetch(store);

  // 1 & 2: Create Business Website review + record approval & change-request feedback
  const bizAnalysis = analyzeRequest(
    'Build a business website with Home, About, and Contact pages. Visitors can view services.'
  );
  const bizCreated = await createClientReview(
    bizAnalysis.generatedBrief,
    getBriefDisplaySections(bizAnalysis.generatedBrief),
    {
      fetchFn,
      origin: 'http://localhost:8888',
      projectId: 'proj-biz-001',
      projectTitle: 'Business Website',
      idempotencyKey: 'share-biz-1',
    }
  );
  let ownerList = saveStoredOwnerReview(bizCreated, storage);
  assert.equal(ownerList.length, 1);

  const bizPub = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${bizCreated.reviewId}`,
    headers: { authorization: `Bearer ${bizCreated.publicShareToken}` },
    store,
  });
  const bizItems = bizPub.body.review.sanitizedBriefSnapshot.sections.flatMap(
    (s) => s.items ?? []
  );
  await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${bizCreated.reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${bizCreated.publicShareToken}`,
    },
    body: {
      requirementId: bizItems[0].id,
      decision: 'approved',
      comment: '',
      idempotencyKey: 'biz-fb-1',
    },
    store,
  });
  await handleReviewsRequest({
    method: 'POST',
    pathname: `/api/reviews/${bizCreated.reviewId}/feedback`,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${bizCreated.publicShareToken}`,
    },
    body: {
      requirementId: bizItems[1].id,
      decision: 'changes_requested',
      comment: 'Add pricing details',
      idempotencyKey: 'biz-fb-2',
    },
    store,
  });

  // 3, 4 & 5: Create & analyze separate PeakFit Fitness Website project, then share its review
  const peakAnalysis = analyzeRequest(
    'Build a fitness studio website for PeakFit with class schedules, trainer profiles, and membership plans.'
  );
  const peakCreated = await createClientReview(
    peakAnalysis.generatedBrief,
    getBriefDisplaySections(peakAnalysis.generatedBrief),
    {
      fetchFn,
      origin: 'http://localhost:8888',
      projectId: 'proj-peak-002',
      projectTitle: '[QA-DUMMY] PeakFit Fitness Website',
      idempotencyKey: 'share-peak-1',
    }
  );
  ownerList = saveStoredOwnerReview(peakCreated, storage);

  // 6: New review has a different reviewId
  assert.notEqual(peakCreated.reviewId, bizCreated.reviewId);
  assert.equal(peakCreated.projectTitle, '[QA-DUMMY] PeakFit Fitness Website');
  assert.equal(peakCreated.projectId, 'proj-peak-002');

  // 7 & 11: Public access to PeakFit shows PeakFit snapshot, NOT Business Website
  const peakPub = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${peakCreated.reviewId}`,
    headers: { authorization: `Bearer ${peakCreated.publicShareToken}` },
    store,
  });
  assert.equal(peakPub.status, 200);
  assert.equal(
    peakPub.body.review.sanitizedBriefSnapshot.title,
    '[QA-DUMMY] PeakFit Fitness Website'
  );
  const peakText = JSON.stringify(peakPub.body.review.sanitizedBriefSnapshot);
  assert.match(peakText, /PeakFit|fitness|class schedules|trainer/i);

  // 8 & 9: Previous Business Website snapshot and feedback history remain completely unchanged
  const bizOwnerAfter = await handleReviewsRequest({
    method: 'GET',
    pathname: `/api/reviews/${bizCreated.reviewId}/feedback`,
    headers: { authorization: `Bearer ${bizCreated.privateOwnerToken}` },
    store,
  });
  assert.equal(bizOwnerAfter.status, 200);
  assert.equal(bizOwnerAfter.body.review.projectTitle, 'Business Website');
  assert.equal(bizOwnerAfter.body.feedbackHistory.length, 2);
  assert.equal(bizOwnerAfter.body.summary.approved, 1);
  assert.equal(bizOwnerAfter.body.summary.changesRequested, 1);

  // 10 & 12: Both reviews are listed & selectable, and PeakFit did NOT supersede Business Website
  const storedAfterPeak = loadStoredOwnerReviews(storage);
  assert.equal(storedAfterPeak.length, 2);
  assert.equal(
    storedAfterPeak.find((r) => r.reviewId === bizCreated.reviewId).versionStatus,
    'active'
  );
  assert.equal(
    storedAfterPeak.find((r) => r.reviewId === peakCreated.reviewId).versionStatus,
    'active'
  );
  assert.equal(
    resolveActiveReviewSelection(storedAfterPeak, {
      activeProjectId: 'proj-peak-002',
      currentSelectedId: bizCreated.reviewId,
    }),
    peakCreated.reviewId
  );
  assert.equal(
    resolveActiveReviewSelection(storedAfterPeak, {
      activeProjectId: 'proj-biz-001',
      currentSelectedId: peakCreated.reviewId,
    }),
    bizCreated.reviewId
  );

  // Same-project v2 share supersedes ONLY PeakFit v1 (never Business Website)
  const peakV2 = await createClientReview(
    peakAnalysis.generatedBrief,
    getBriefDisplaySections(peakAnalysis.generatedBrief),
    {
      fetchFn,
      origin: 'http://localhost:8888',
      projectId: 'proj-peak-002',
      projectTitle: '[QA-DUMMY] PeakFit Fitness Website',
      idempotencyKey: 'share-peak-2',
    }
  );
  const storedAfterV2 = saveStoredOwnerReview(peakV2, storage);
  assert.equal(
    storedAfterV2.find((r) => r.reviewId === peakCreated.reviewId).versionStatus,
    'superseded'
  );
  assert.equal(
    storedAfterV2.find((r) => r.reviewId === peakV2.reviewId).versionStatus,
    'active'
  );
  assert.equal(
    storedAfterV2.find((r) => r.reviewId === bizCreated.reviewId).versionStatus,
    'active'
  );

  // 13: Retry with same idempotencyKey returns existing review without creating a duplicate
  const peakRetry = await createClientReview(
    peakAnalysis.generatedBrief,
    getBriefDisplaySections(peakAnalysis.generatedBrief),
    {
      fetchFn,
      origin: 'http://localhost:8888',
      projectId: 'proj-peak-002',
      projectTitle: '[QA-DUMMY] PeakFit Fitness Website',
      idempotencyKey: 'share-peak-2',
    }
  );
  assert.equal(peakRetry.reviewId, peakV2.reviewId);
});
