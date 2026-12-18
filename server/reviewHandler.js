import { createRateLimiter } from './rateLimiter.js';
import {
  MAX_FEEDBACK_COMMENT_LENGTH,
  validateSanitizedSnapshotPayload,
} from '../src/utils/reviewSnapshot.js';
import {
  appendFeedbackRecord,
  authorizeReviewAccess,
  computeLatestDecisions,
  createReviewRecord,
  listReviewFeedback,
} from './reviewStore.js';

const defaultReviewLimiter = createRateLimiter({
  maxRequests: 45,
  windowMs: 60_000,
});

function parseBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') return '';
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function isSameOriginAllowed(origin, host) {
  if (!origin || !host) return true;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === String(host).trim().toLowerCase();
  } catch {
    return false;
  }
}

function parseReviewRoute(pathname) {
  const clean = String(pathname ?? '').replace(/\/+$/, '');
  if (clean === '/api/reviews') {
    return { route: 'create', reviewId: null };
  }
  const feedbackMatch = clean.match(/^\/api\/reviews\/([^/]+)\/feedback$/);
  if (feedbackMatch) {
    return { route: 'feedback', reviewId: decodeURIComponent(feedbackMatch[1]) };
  }
  const singleMatch = clean.match(/^\/api\/reviews\/([^/]+)$/);
  if (singleMatch) {
    return { route: 'single', reviewId: decodeURIComponent(singleMatch[1]) };
  }
  return { route: null, reviewId: null };
}

function buildOwnerSummary(requirementIds = [], latestDecisions = {}) {
  let approved = 0;
  let changesRequested = 0;
  let awaitingReview = 0;

  for (const id of requirementIds) {
    const latest = latestDecisions[id];
    if (!latest) {
      awaitingReview += 1;
    } else if (latest.decision === 'approved') {
      approved += 1;
    } else if (latest.decision === 'changes_requested') {
      changesRequested += 1;
    } else {
      awaitingReview += 1;
    }
  }

  return {
    totalRequirements: requirementIds.length,
    approved,
    changesRequested,
    awaitingReview,
  };
}

/**
 * Pure HTTP handler for BriefReady Client Review & Feedback API endpoints.
 * Supports Netlify Functions v2, Vite dev middleware, and Node unit tests.
 */
export async function handleReviewsRequest({
  method = 'GET',
  pathname = '/api/reviews',
  headers = {},
  body = null,
  clientIp = 'anonymous',
  store,
  rateLimiter = defaultReviewLimiter,
  nowFn = () => Date.now(),
  logger = console,
} = {}) {
  const upperMethod = String(method).toUpperCase();
  const origin = headers.origin ?? headers.Origin ?? '';
  const host = headers.host ?? headers.Host ?? '';

  if (!isSameOriginAllowed(origin, host)) {
    return {
      status: 403,
      body: {
        ok: false,
        code: 'FORBIDDEN_ORIGIN',
        message: 'Cross-origin requests are not permitted.',
      },
    };
  }

  if (!store) {
    return {
      status: 503,
      body: {
        ok: false,
        code: 'STORAGE_UNAVAILABLE',
        message: 'Review storage service is unavailable.',
      },
    };
  }

  const limit = rateLimiter.check(clientIp);
  if (!limit.allowed) {
    return {
      status: 429,
      headers: { 'Retry-After': String(limit.retryAfterSeconds) },
      body: {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Too many review requests. Please wait a moment and try again.',
      },
    };
  }

  const { route, reviewId } = parseReviewRoute(pathname);
  if (!route) {
    return {
      status: 404,
      body: {
        ok: false,
        code: 'NOT_FOUND',
        message: 'Review API endpoint not found.',
      },
    };
  }

  const contentType = String(headers['content-type'] ?? headers['Content-Type'] ?? '').toLowerCase();

  try {
    // A. POST /api/reviews — Create shareable review snapshot
    if (route === 'create') {
      if (upperMethod !== 'POST') {
        return {
          status: 405,
          headers: { Allow: 'POST' },
          body: { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST to create a review.' },
        };
      }

      if (contentType && !contentType.includes('application/json')) {
        return {
          status: 415,
          body: { ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json.' },
        };
      }

      const snapshotInput = body?.sanitizedBriefSnapshot ?? body?.briefSnapshot ?? null;
      const validation = validateSanitizedSnapshotPayload(snapshotInput);
      if (!validation.valid) {
        return {
          status: 400,
          body: {
            ok: false,
            code: 'INVALID_SNAPSHOT',
            message: validation.error,
          },
        };
      }

      const projectId =
        typeof body?.projectId === 'string' ? body.projectId.trim().slice(0, 128) : '';
      const idempotencyKey =
        typeof body?.idempotencyKey === 'string'
          ? body.idempotencyKey.trim().slice(0, 128)
          : '';

      const created = await createReviewRecord({
        store,
        projectId,
        projectTitle: validation.projectTitle,
        sanitizedBriefSnapshot: validation.sanitizedBriefSnapshot,
        requirementIds: validation.requirementIds,
        idempotencyKey,
        nowMs: nowFn(),
      });

      return {
        status: created.deduplicated ? 200 : 201,
        body: {
          ok: true,
          ...created,
        },
      };
    }

    const token = parseBearerToken(headers.authorization ?? headers.Authorization ?? '');

    // B. GET /api/reviews/:reviewId — Retrieve sanitized brief (PUBLIC share token)
    if (route === 'single') {
      if (upperMethod !== 'GET') {
        return {
          status: 405,
          headers: { Allow: 'GET' },
          body: { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use GET to retrieve a shared brief.' },
        };
      }

      const auth = await authorizeReviewAccess({
        store,
        reviewId,
        token,
        requiredRole: 'share',
        nowMs: nowFn(),
      });
      if (!auth.ok) {
        return {
          status: auth.status,
          body: { ok: false, code: auth.code, message: auth.message },
        };
      }

      const feedbackHistory = await listReviewFeedback(store, reviewId);
      const latestDecisions = computeLatestDecisions(feedbackHistory);

      return {
        status: 200,
        body: {
          ok: true,
          review: {
            reviewId: auth.review.reviewId,
            projectTitle: auth.review.projectTitle,
            sanitizedBriefSnapshot: auth.review.sanitizedBriefSnapshot,
            createdAt: auth.review.createdAt,
            expiresAt: auth.review.expiresAt,
            reviewStatus: auth.review.reviewStatus,
          },
          latestDecisions,
        },
      };
    }

    // C & D. /api/reviews/:reviewId/feedback
    if (route === 'feedback') {
      // C. POST /api/reviews/:reviewId/feedback — Submit client feedback (PUBLIC share token)
      if (upperMethod === 'POST') {
        if (contentType && !contentType.includes('application/json')) {
          return {
            status: 415,
            body: { ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json.' },
          };
        }

        const auth = await authorizeReviewAccess({
          store,
          reviewId,
          token,
          requiredRole: 'share',
          nowMs: nowFn(),
        });
        if (!auth.ok) {
          return {
            status: auth.status,
            body: { ok: false, code: auth.code, message: auth.message },
          };
        }

        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return {
            status: 400,
            body: { ok: false, code: 'INVALID_PAYLOAD', message: 'Request body must be a JSON object.' },
          };
        }

        const requirementId = typeof body.requirementId === 'string' ? body.requirementId.trim() : '';
        const decision = typeof body.decision === 'string' ? body.decision.trim() : '';
        const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
        const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

        if (!requirementId || !Array.isArray(auth.review.requirementIds) || !auth.review.requirementIds.includes(requirementId)) {
          return {
            status: 400,
            body: {
              ok: false,
              code: 'INVALID_REQUIREMENT_ID',
              message: 'The specified requirementId does not exist in this shared brief.',
            },
          };
        }

        if (decision !== 'approved' && decision !== 'changes_requested') {
          return {
            status: 400,
            body: {
              ok: false,
              code: 'INVALID_DECISION',
              message: 'Decision must be either "approved" or "changes_requested".',
            },
          };
        }

        if (comment.length > MAX_FEEDBACK_COMMENT_LENGTH) {
          return {
            status: 400,
            body: {
              ok: false,
              code: 'COMMENT_TOO_LONG',
              message: `Feedback comment cannot exceed ${MAX_FEEDBACK_COMMENT_LENGTH} characters.`,
            },
          };
        }

        if (decision === 'changes_requested' && comment.length < 3) {
          return {
            status: 400,
            body: {
              ok: false,
              code: 'COMMENT_REQUIRED',
              message: 'Please provide a brief explanation when requesting changes.',
            },
          };
        }

        const appended = await appendFeedbackRecord({
          store,
          review: auth.review,
          requirementId,
          decision,
          comment,
          idempotencyKey,
          nowMs: nowFn(),
        });

        const feedbackHistory = await listReviewFeedback(store, reviewId);
        const latestDecisions = computeLatestDecisions(feedbackHistory);

        return {
          status: appended.deduplicated ? 200 : 201,
          body: {
            ok: true,
            deduplicated: appended.deduplicated,
            feedback: appended.feedback,
            latestDecisions,
          },
        };
      }

      // D. GET /api/reviews/:reviewId/feedback — Retrieve full feedback history (PRIVATE owner token)
      if (upperMethod === 'GET') {
        const auth = await authorizeReviewAccess({
          store,
          reviewId,
          token,
          requiredRole: 'owner',
          nowMs: nowFn(),
        });
        if (!auth.ok) {
          return {
            status: auth.status,
            body: { ok: false, code: auth.code, message: auth.message },
          };
        }

        const feedbackHistory = await listReviewFeedback(store, reviewId);
        const latestDecisions = computeLatestDecisions(feedbackHistory);
        const summary = buildOwnerSummary(auth.review.requirementIds, latestDecisions);

        return {
          status: 200,
          body: {
            ok: true,
            review: {
              reviewId: auth.review.reviewId,
              projectTitle: auth.review.projectTitle,
              sanitizedBriefSnapshot: auth.review.sanitizedBriefSnapshot,
              createdAt: auth.review.createdAt,
              expiresAt: auth.review.expiresAt,
              reviewStatus: auth.review.reviewStatus,
            },
            feedbackHistory,
            latestDecisions,
            summary,
          },
        };
      }

      return {
        status: 405,
        headers: { Allow: 'GET, POST' },
        body: { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use GET (owner) or POST (client).' },
      };
    }

    return {
      status: 404,
      body: { ok: false, code: 'NOT_FOUND', message: 'Unknown review route.' },
    };
  } catch (err) {
    logger?.error?.('[BriefReady] Review API storage failure', {
      route,
      code: err?.code ?? 'STORAGE_ERROR',
    });
    return {
      status: 500,
      body: {
        ok: false,
        code: 'REVIEW_STORAGE_ERROR',
        message: 'Unable to complete review storage operation right now. Please try again.',
      },
    };
  }
}
