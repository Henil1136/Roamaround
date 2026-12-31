// Lightweight in-memory rate limiter — no extra dependency needed.
// Protects proxy endpoints that call quota-limited free external APIs
// (Amadeus: 2000/mo, OpenTripMap: 5000/day) from being exhausted by
// a single user hammering the endpoint.
//
// For multi-server / production deployments, swap this for a Redis-backed
// limiter (e.g. rate-limit-redis) — this is sufficient for a single instance.

const buckets = new Map();
const MAX_BUCKETS = 10000;

// Each call to rateLimit({...}) creates one logical limiter (e.g. the
// general "/api" limiter vs. the stricter per-route registerLimiter).
// Without a unique instance id, two limiters mounted on paths that
// resolve to the same `${req.baseUrl}${req.path}` string (which happens
// whenever a route-specific limiter sits under a path already covered
// by a broader one, like /api/auth/register under /api) collided on the
// same bucket and double-incremented it on every request — tripping
// roughly twice as fast as either limiter's own `max` intended.
let limiterInstanceCounter = 0;

function rateLimit({ windowMs = 60 * 1000, max = 20 } = {}) {
  const instanceId = ++limiterInstanceCounter;
  return (req, res, next) => {
    const key = `${instanceId}:${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      // Prevent unbounded growth: evict oldest if at capacity
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.entries().next().value;
        if (oldest) buckets.delete(oldest[0]);
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        message: "Too many requests. Please wait a moment and try again.",
        retryAfter,
      });
    }

    next();
  };
}

// Aggressive periodic cleanup (every 60s instead of 5min)
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (now > bucket.resetAt) buckets.delete(key);
  }
}, 60 * 1000);

module.exports = rateLimit;
