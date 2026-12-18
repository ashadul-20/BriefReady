import { buildSanitizedBriefSnapshot } from './reviewSnapshot.js';
import { STORAGE_KEYS, readStoredJson, writeStoredJson } from './storage.js';

export function buildPublicReviewUrl(reviewId, publicShareToken, origin = null) {
  const baseOrigin =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://briefready2021.netlify.app');
  return `${baseOrigin}/?review=${encodeURIComponent(reviewId)}#token=${encodeURIComponent(publicShareToken)}`;
}

export function parseClientReviewLocation(locationObj = null) {
  const loc =
    locationObj ?? (typeof window !== 'undefined' ? window.location : null);
  if (!loc) return null;

  try {
    const searchParams = new URLSearchParams(loc.search || '');
    const reviewId = searchParams.get('review')?.trim() || '';
    if (!reviewId) return null;

    const rawHash = String(loc.hash || '').replace(/^#/, '');
    const hashParams = new URLSearchParams(rawHash);
    const token = hashParams.get('token')?.trim() || '';

    return { reviewId, token };
  } catch {
    return null;
  }
}

export async function createClientReview(
  brief,
  displaySections = null,
  {
    endpoint = '/api/reviews',
    fetchFn = globalThis.fetch,
    origin = null,
    projectId = '',
    projectTitle = '',
    idempotencyKey = '',
  } = {}
) {
  const { sanitizedBriefSnapshot } = buildSanitizedBriefSnapshot(
    brief,
    displaySections,
    { projectTitle, projectId }
  );

  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sanitizedBriefSnapshot,
      ...(projectId ? { projectId } : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    throw new Error(
      payload?.message || `Unable to create client review (HTTP ${response.status}).`
    );
  }

  const shareUrl = buildPublicReviewUrl(
    payload.reviewId,
    payload.publicShareToken,
    origin
  );

  return {
    reviewId: payload.reviewId,
    ...(payload.projectId || projectId
      ? { projectId: payload.projectId || projectId }
      : {}),
    projectTitle: payload.projectTitle,
    createdAt: payload.createdAt,
    expiresAt: payload.expiresAt,
    reviewStatus: payload.reviewStatus,
    versionStatus: 'active',
    publicShareToken: payload.publicShareToken,
    privateOwnerToken: payload.privateOwnerToken,
    shareUrl,
  };
}

export async function fetchSharedReview(
  reviewId,
  publicToken,
  { fetchFn = globalThis.fetch } = {}
) {
  const response = await fetchFn(`/api/reviews/${encodeURIComponent(reviewId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${publicToken}`,
    },
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    const err = new Error(
      payload?.message || `Unable to load shared review (HTTP ${response.status}).`
    );
    err.status = response.status;
    err.code = payload?.code || 'REVIEW_LOAD_ERROR';
    throw err;
  }

  return payload;
}

export async function submitClientFeedback(
  reviewId,
  publicToken,
  { requirementId, decision, comment = '', idempotencyKey = '' },
  { fetchFn = globalThis.fetch } = {}
) {
  const response = await fetchFn(
    `/api/reviews/${encodeURIComponent(reviewId)}/feedback`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${publicToken}`,
      },
      body: JSON.stringify({
        requirementId,
        decision,
        comment,
        idempotencyKey,
      }),
    }
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    const err = new Error(
      payload?.message || `Unable to submit feedback (HTTP ${response.status}).`
    );
    err.status = response.status;
    err.code = payload?.code || 'FEEDBACK_SUBMIT_ERROR';
    throw err;
  }

  return payload;
}

export function buildFeedbackActionSignature(requirementId, decision, comment = '') {
  return `${String(requirementId ?? '').trim()}::${String(decision ?? '').trim()}::${String(comment ?? '').trim()}`;
}

export function isAlreadyApprovedUnchanged(latestDecisions, requirementId, comment = '') {
  const latest = latestDecisions?.[requirementId];
  if (!latest || latest.decision !== 'approved') {
    return false;
  }
  return String(latest.comment ?? '').trim() === String(comment ?? '').trim();
}

export async function fetchOwnerReviewFeedback(
  reviewId,
  ownerToken,
  { fetchFn = globalThis.fetch } = {}
) {
  const response = await fetchFn(
    `/api/reviews/${encodeURIComponent(reviewId)}/feedback`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${ownerToken}`,
      },
    }
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    const err = new Error(
      payload?.message || `Unable to load client feedback (HTTP ${response.status}).`
    );
    err.status = response.status;
    err.code = payload?.code || 'OWNER_FEEDBACK_ERROR';
    throw err;
  }

  return payload;
}

export function loadStoredOwnerReviews(storage = null) {
  const raw = readStoredJson(STORAGE_KEYS.CLIENT_REVIEWS, [], storage);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r) =>
      r &&
      typeof r === 'object' &&
      typeof r.reviewId === 'string' &&
      typeof r.privateOwnerToken === 'string' &&
      typeof r.shareUrl === 'string'
  );
}

export function saveStoredOwnerReview(record, storage = null) {
  const existing = loadStoredOwnerReviews(storage);
  const nextProjectId =
    typeof record?.projectId === 'string' ? record.projectId.trim() : '';

  const normalizedNew = {
    ...record,
    versionStatus: record?.versionStatus || 'active',
  };

  // Mark older reviews for the SAME projectId as superseded while preserving
  // their records, snapshots, links, and feedback history. Never supersede other projects.
  const updatedExisting = existing
    .filter((r) => r.reviewId !== normalizedNew.reviewId)
    .map((r) => {
      if (
        nextProjectId &&
        typeof r.projectId === 'string' &&
        r.projectId.trim() === nextProjectId &&
        r.versionStatus !== 'superseded'
      ) {
        return {
          ...r,
          versionStatus: 'superseded',
          supersededByReviewId: normalizedNew.reviewId,
        };
      }
      return r;
    });

  const updated = [normalizedNew, ...updatedExisting].slice(0, 25);
  writeStoredJson(STORAGE_KEYS.CLIENT_REVIEWS, updated, storage);
  return updated;
}

export function resolveActiveReviewSelection(
  ownerReviews = [],
  { activeProjectId = '', currentSelectedId = '' } = {}
) {
  if (!Array.isArray(ownerReviews) || ownerReviews.length === 0) {
    return '';
  }

  if (activeProjectId) {
    const projectReviews = ownerReviews.filter(
      (r) => r.projectId === activeProjectId
    );
    if (projectReviews.length > 0) {
      const currentInProject = projectReviews.find(
        (r) => r.reviewId === currentSelectedId
      );
      if (currentInProject) {
        return currentInProject.reviewId;
      }
      const activeInProject =
        projectReviews.find((r) => r.versionStatus !== 'superseded') ??
        projectReviews[0];
      return activeInProject.reviewId;
    }
  }

  if (
    currentSelectedId &&
    ownerReviews.some((r) => r.reviewId === currentSelectedId)
  ) {
    return currentSelectedId;
  }

  return ownerReviews[0]?.reviewId ?? '';
}
