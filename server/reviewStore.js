import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { REVIEW_EXPIRY_DAYS } from '../src/utils/reviewSnapshot.js';

export const BASE_REVIEWS_STORE_NAME = 'briefready-client-reviews';

export function resolveReviewsStoreName(context = null, env = process.env) {
  const deployContext = String(
    context?.deploy?.context ?? env?.CONTEXT ?? 'production'
  )
    .trim()
    .toLowerCase();

  // Isolate deploy-preview and branch-deploy environments from production data.
  if (deployContext === 'deploy-preview' || deployContext === 'branch-deploy') {
    return `${BASE_REVIEWS_STORE_NAME}-${deployContext}`;
  }
  return BASE_REVIEWS_STORE_NAME;
}

export function getNetlifyReviewsBlobStore({ context = null, env = process.env } = {}) {
  const name = resolveReviewsStoreName(context, env);
  return getStore({ name, consistency: 'strong' });
}

/**
 * In-memory Blobs-compatible store for automated unit tests and plain Vite dev fallback.
 * Implements `get`, `setJSON` (with `onlyIfNew`), and `list` (with `prefix`).
 */
export function createInMemoryBlobStore() {
  const entries = new Map();

  return {
    async get(key, options = {}) {
      if (!entries.has(key)) return null;
      const raw = entries.get(key);
      if (options?.type === 'json') {
        return JSON.parse(raw);
      }
      return raw;
    },

    async setJSON(key, value, options = {}) {
      if (options?.onlyIfNew && entries.has(key)) {
        return { modified: false };
      }
      entries.set(key, JSON.stringify(value));
      return { modified: true };
    },

    async list({ prefix = '' } = {}) {
      const blobs = [];
      for (const key of entries.keys()) {
        if (key.startsWith(prefix)) {
          blobs.push({ key });
        }
      }
      blobs.sort((a, b) => a.key.localeCompare(b.key));
      return { blobs };
    },
  };
}

export function generateAccessToken(prefix = 'br') {
  // 32 random bytes = 256 bits of cryptographic entropy.
  return `${prefix}_${crypto.randomBytes(32).toString('base64url')}`;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token ?? ''), 'utf8').digest('hex');
}

export function timingSafeTokenHashEqual(hashA, hashB) {
  if (typeof hashA !== 'string' || typeof hashB !== 'string') return false;
  if (hashA.length !== 64 || hashB.length !== 64) return false;
  try {
    const bufA = Buffer.from(hashA, 'hex');
    const bufB = Buffer.from(hashB, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function isReviewExpired(review, nowMs = Date.now()) {
  if (!review?.expiresAt) return true;
  const expiresMs = Date.parse(review.expiresAt);
  if (!Number.isFinite(expiresMs)) return true;
  return nowMs > expiresMs;
}

export function computeLatestDecisions(feedbackHistory = []) {
  const latest = {};
  for (const entry of feedbackHistory) {
    if (!entry?.requirementId) continue;
    latest[entry.requirementId] = {
      feedbackId: entry.feedbackId,
      decision: entry.decision,
      comment: entry.comment,
      createdAt: entry.createdAt,
    };
  }
  return latest;
}

export async function createReviewRecord({
  store,
  projectId = '',
  projectTitle,
  sanitizedBriefSnapshot,
  requirementIds,
  idempotencyKey = '',
  nowMs = Date.now(),
}) {
  const cleanProjectId =
    typeof projectId === 'string' && projectId.trim().length > 0
      ? projectId.trim().slice(0, 128)
      : '';
  const cleanIdem =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim().slice(0, 128)
      : '';

  if (cleanIdem) {
    const idemHash = hashToken(`create-review:${cleanIdem}`);
    const idemKey = `idempotency/create/${idemHash}`;
    const existing = await store.get(idemKey, { type: 'json' });
    if (existing && typeof existing === 'object' && existing.reviewId) {
      return { ...existing, deduplicated: true };
    }
  }

  const reviewId = `rev_${crypto.randomUUID()}`;
  const publicShareToken = generateAccessToken('br_pub');
  const privateOwnerToken = generateAccessToken('br_own');
  const shareTokenHash = hashToken(publicShareToken);
  const ownerTokenHash = hashToken(privateOwnerToken);

  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(
    nowMs + REVIEW_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const reviewRecord = {
    schemaVersion: 1,
    reviewId,
    ...(cleanProjectId ? { projectId: cleanProjectId } : {}),
    projectTitle,
    sanitizedBriefSnapshot,
    requirementIds,
    createdAt,
    expiresAt,
    reviewStatus: 'active',
    shareTokenHash,
    ownerTokenHash,
  };

  const pendingRecord = {
    ...reviewRecord,
    reviewStatus: 'creating',
  };

  const writeResult = await store.setJSON(`reviews/${reviewId}`, pendingRecord, {
    onlyIfNew: true,
  });
  if (writeResult && writeResult.modified === false) {
    throw new Error('Review ID collision detected; please retry.');
  }

  await store.setJSON(
    `tokens/share/${shareTokenHash}`,
    { reviewId, role: 'share', expiresAt },
    { onlyIfNew: true }
  );
  await store.setJSON(
    `tokens/owner/${ownerTokenHash}`,
    { reviewId, role: 'owner', expiresAt },
    { onlyIfNew: true }
  );

  // Promote to active ONLY after review record and both token index records are persisted.
  const activeReviewRecord = {
    ...reviewRecord,
    reviewStatus: 'active',
  };
  await store.setJSON(`reviews/${reviewId}`, activeReviewRecord);

  const responsePayload = {
    reviewId,
    ...(cleanProjectId ? { projectId: cleanProjectId } : {}),
    projectTitle,
    createdAt,
    expiresAt,
    reviewStatus: 'active',
    publicShareToken,
    privateOwnerToken,
  };

  if (cleanIdem) {
    const idemHash = hashToken(`create-review:${cleanIdem}`);
    await store.setJSON(`idempotency/create/${idemHash}`, responsePayload, {
      onlyIfNew: true,
    });
  }

  return responsePayload;
}

export async function authorizeReviewAccess({
  store,
  reviewId,
  token,
  requiredRole,
  nowMs = Date.now(),
}) {
  if (!reviewId || typeof reviewId !== 'string' || !/^rev_[a-zA-Z0-9-]+$/.test(reviewId)) {
    return { ok: false, status: 400, code: 'INVALID_REVIEW_ID', message: 'Invalid review ID.' };
  }

  if (!token || typeof token !== 'string' || token.trim().length < 16) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing or invalid authorization token.',
    };
  }

  const review = await store.get(`reviews/${reviewId}`, { type: 'json' });
  if (!review) {
    return {
      ok: false,
      status: 404,
      code: 'REVIEW_NOT_FOUND',
      message: 'This review link does not exist or could not be found.',
    };
  }

  const presentedHash = hashToken(token.trim());
  const matchesShare = timingSafeTokenHashEqual(presentedHash, review.shareTokenHash);
  const matchesOwner = timingSafeTokenHashEqual(presentedHash, review.ownerTokenHash);

  if (!matchesShare && !matchesOwner) {
    return {
      ok: false,
      status: 403,
      code: 'INVALID_TOKEN',
      message: 'Access denied: invalid review token.',
    };
  }

  if (requiredRole === 'owner' && !matchesOwner) {
    return {
      ok: false,
      status: 403,
      code: 'OWNER_TOKEN_REQUIRED',
      message: 'Owner credentials are required to access feedback history.',
    };
  }

  if (requiredRole === 'share' && !matchesShare) {
    return {
      ok: false,
      status: 403,
      code: 'SHARE_TOKEN_REQUIRED',
      message: 'A valid public review token is required for this endpoint.',
    };
  }

  if (review.reviewStatus !== 'active') {
    return {
      ok: false,
      status: 409,
      code: 'REVIEW_INCOMPLETE',
      message: 'This review link is incomplete or not yet active.',
    };
  }

  if (isReviewExpired(review, nowMs)) {
    return {
      ok: false,
      status: 410,
      code: 'REVIEW_EXPIRED',
      message: 'This client review link has expired (30-day limit).',
    };
  }

  return { ok: true, review };
}

export async function listReviewFeedback(store, reviewId) {
  const prefix = `feedback/${reviewId}/`;
  const listed = await store.list({ prefix });
  const blobs = Array.isArray(listed?.blobs) ? [...listed.blobs] : [];
  blobs.sort((a, b) => a.key.localeCompare(b.key));

  const records = [];
  for (const entry of blobs) {
    const item = await store.get(entry.key, { type: 'json' });
    if (item && typeof item === 'object') {
      records.push(item);
    }
  }

  records.sort((a, b) => {
    const timeDiff = Date.parse(a.createdAt || 0) - Date.parse(b.createdAt || 0);
    if (timeDiff !== 0) return timeDiff;
    return String(a.feedbackId ?? '').localeCompare(String(b.feedbackId ?? ''));
  });

  return records;
}

export async function appendFeedbackRecord({
  store,
  review,
  requirementId,
  decision,
  comment,
  idempotencyKey = '',
  nowMs = Date.now(),
}) {
  const normalizedComment = typeof comment === 'string' ? comment.trim() : '';
  const cleanIdem =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim().slice(0, 128)
      : '';

  if (cleanIdem) {
    const idemHash = hashToken(`${review.reviewId}:${cleanIdem}`);
    const idemBlobKey = `idempotency/${review.reviewId}/${idemHash}`;
    const existingIdem = await store.get(idemBlobKey, { type: 'json' });

    if (existingIdem && typeof existingIdem === 'object') {
      // Support both legacy direct-record format and staged { feedbackKey, feedbackRecord } format.
      if (existingIdem.feedbackKey && existingIdem.feedbackRecord) {
        const storedFeedback = await store.get(existingIdem.feedbackKey, {
          type: 'json',
        });
        if (storedFeedback && typeof storedFeedback === 'object') {
          return { deduplicated: true, feedback: storedFeedback };
        }
        // Previous attempt failed after claiming idempotencyKey before writing feedbackKey: recover now.
        await store.setJSON(existingIdem.feedbackKey, existingIdem.feedbackRecord, {
          onlyIfNew: true,
        });
        return { deduplicated: false, feedback: existingIdem.feedbackRecord };
      }
      return { deduplicated: true, feedback: existingIdem };
    }
  }

  // Prevent consecutive identical feedback submissions for the same requirement
  // (requirementId + decision + normalized comment) while still allowing genuine transitions or updated comments.
  const existingHistory = await listReviewFeedback(store, review.reviewId);
  const reqHistoryCount = existingHistory.filter(
    (fb) => fb.requirementId === requirementId
  ).length;
  const latestByReq = computeLatestDecisions(existingHistory);
  const latestForReq = latestByReq[requirementId];
  if (
    latestForReq &&
    latestForReq.decision === decision &&
    String(latestForReq.comment ?? '').trim() === normalizedComment
  ) {
    return { deduplicated: true, feedback: latestForReq };
  }

  const idemHash = cleanIdem ? hashToken(`${review.reviewId}:${cleanIdem}`) : '';
  const feedbackId = cleanIdem
    ? `fb_${idemHash.slice(0, 24)}`
    : `fb_${crypto.randomUUID()}`;
  const createdAt = new Date(nowMs).toISOString();
  const paddedTs = String(nowMs).padStart(15, '0');
  const feedbackKey = `feedback/${review.reviewId}/${paddedTs}-${feedbackId}`;

  const feedbackRecord = {
    schemaVersion: 1,
    feedbackId,
    reviewId: review.reviewId,
    requirementId,
    decision,
    comment: normalizedComment,
    createdAt,
    idempotencyKey: cleanIdem || feedbackId,
  };

  // Sequence claim prevents concurrent identical submissions without the same idempotencyKey from creating duplicates.
  const seqBlobKey = `feedback-seq/${review.reviewId}/${requirementId}/${reqHistoryCount}`;
  const seqClaim = await store.setJSON(
    seqBlobKey,
    { feedbackKey, feedbackRecord },
    { onlyIfNew: true }
  );
  if (seqClaim && seqClaim.modified === false) {
    const racedSeq = await store.get(seqBlobKey, { type: 'json' });
    if (
      racedSeq?.feedbackRecord &&
      racedSeq.feedbackRecord.decision === decision &&
      String(racedSeq.feedbackRecord.comment ?? '').trim() === normalizedComment
    ) {
      await store.setJSON(racedSeq.feedbackKey, racedSeq.feedbackRecord, {
        onlyIfNew: true,
      });
      return { deduplicated: true, feedback: racedSeq.feedbackRecord };
    }
  }

  if (cleanIdem) {
    const idemBlobKey = `idempotency/${review.reviewId}/${idemHash}`;
    const claim = await store.setJSON(
      idemBlobKey,
      { feedbackKey, feedbackRecord },
      { onlyIfNew: true }
    );

    if (claim && claim.modified === false) {
      const racedIdem = await store.get(idemBlobKey, { type: 'json' });
      if (racedIdem?.feedbackKey && racedIdem?.feedbackRecord) {
        await store.setJSON(racedIdem.feedbackKey, racedIdem.feedbackRecord, {
          onlyIfNew: true,
        });
        return { deduplicated: true, feedback: racedIdem.feedbackRecord };
      }
    }
  }

  await store.setJSON(feedbackKey, feedbackRecord, { onlyIfNew: true });
  return { deduplicated: false, feedback: feedbackRecord };
}
