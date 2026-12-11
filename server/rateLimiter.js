/**
 * Simple in-memory sliding-window rate limiter keyed by client identifier (IP).
 * Suitable for local dev and single-instance / warm serverless protection.
 */
export function createRateLimiter({
  maxRequests = 15,
  windowMs = 60_000,
  nowFn = () => Date.now(),
} = {}) {
  const buckets = new Map();

  function pruneOldEntries(now) {
    if (buckets.size < 250) {
      return;
    }
    const cutoff = now - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, recent);
      }
    }
  }

  return {
    check(clientKey = 'anonymous') {
      const now = nowFn();
      const cutoff = now - windowMs;
      pruneOldEntries(now);

      const key = String(clientKey || 'anonymous');
      const existing = buckets.get(key) ?? [];
      const recent = existing.filter((ts) => ts > cutoff);

      if (recent.length >= maxRequests) {
        const oldest = recent[0];
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + windowMs - now) / 1000)
        );
        buckets.set(key, recent);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      recent.push(now);
      buckets.set(key, recent);

      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - recent.length),
        retryAfterSeconds: 0,
      };
    },

    reset() {
      buckets.clear();
    },
  };
}
