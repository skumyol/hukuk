import { ErrorCodes, error } from "../shared/error-envelope";

// SPEC-007 §4 (D28) — Fine-grained per-tenant + per-user rate limiting
// In-process token bucket implementation for MVP scale (single-node).
// At cloud migration, replace with Redis-backed or Postgres-backed buckets.

type Bucket = {
  tokens: number;
  lastRefill: number;
};

type BucketConfig = {
  capacity: number;
  refillRatePerSecond: number;
};

type RateLimitKey = string;

type RateLimitScope = "tenant" | "user" | "ip";

type RateLimitRule = {
  pattern: RegExp;
  scope: RateLimitScope;
  config: BucketConfig;
};

// Per-route rate limit rules (matched in order, first match wins)
const rules: RateLimitRule[] = [
  // AI endpoints — expensive, strict limit
  {
    pattern: /^\/api\/ai\./,
    scope: "tenant",
    config: { capacity: 20, refillRatePerSecond: 0.5 }, // 20 burst, refill 1 per 2s
  },
  // Auth endpoints — brute-force protection
  {
    pattern: /^\/api\/auth\./,
    scope: "ip",
    config: { capacity: 10, refillRatePerSecond: 0.1 }, // 10 burst, refill 1 per 10s
  },
  // Upload endpoints — moderate limit
  {
    pattern: /^\/api\/document\.(requestUpload|commitUpload|batchImport|batchCommit)$/,
    scope: "tenant",
    config: { capacity: 30, refillRatePerSecond: 1 },
  },
  // Import endpoints
  {
    pattern: /^\/api\/import\./,
    scope: "tenant",
    config: { capacity: 10, refillRatePerSecond: 0.2 },
  },
];

const defaultRule: BucketConfig = {
  capacity: 120,
  refillRatePerSecond: 2, // 120 burst, refill 2/s
};

const buckets = new Map<RateLimitKey, Bucket>();

// Prune stale buckets periodically (every 5 minutes)
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
let lastPrune = Date.now();

function pruneStaleBuckets() {
  const now = Date.now();
  if (now - lastPrune < PRUNE_INTERVAL_MS) return;
  lastPrune = now;
  const staleThreshold = now - 10 * 60 * 1000; // 10 min idle
  for (const [key, bucket] of buckets) {
    if (bucket.lastRefill < staleThreshold) {
      buckets.delete(key);
    }
  }
}

function findRule(path: string): RateLimitRule | null {
  for (const rule of rules) {
    if (rule.pattern.test(path)) return rule;
  }
  return null;
}

function refill(bucket: Bucket, config: BucketConfig): void {
  const now = Date.now();
  const elapsedSec = (now - bucket.lastRefill) / 1000;
  bucket.tokens = Math.min(config.capacity, bucket.tokens + elapsedSec * config.refillRatePerSecond);
  bucket.lastRefill = now;
}

export type RateLimitContext = {
  tenantId?: string;
  userId?: string;
  ip: string;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
};

export function checkRateLimit(
  path: string,
  ctx: RateLimitContext,
): RateLimitResult {
  pruneStaleBuckets();

  const rule = findRule(path);
  const config = rule?.config ?? defaultRule;
  const scope = rule?.scope ?? "tenant";

  // Build key
  let scopeId: string;
  if (scope === "tenant" && ctx.tenantId) {
    scopeId = `t:${ctx.tenantId}`;
  } else if (scope === "user" && ctx.userId) {
    scopeId = `u:${ctx.userId}`;
  } else {
    scopeId = `i:${ctx.ip}`;
  }

  const key = `${scopeId}:${path}`;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { tokens: config.capacity, lastRefill: Date.now() };
    buckets.set(key, bucket);
  }

  refill(bucket, config);

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterSec: 0 };
  }

  const retryAfterSec = Math.ceil((1 - bucket.tokens) / config.refillRatePerSecond);
  return { allowed: false, remaining: 0, retryAfterSec };
}

export function rateLimitResponse(retryAfterSec: number): Response {
  return Response.json(
    error(ErrorCodes.RATE_LIMITED, "Rate limit exceeded. Please retry later."),
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Status": "limited",
      },
    },
  );
}

// Extract client IP from request (handles Caddy/proxy headers)
export function extractIp(req: Request): string {
  const forwarded = req.headers.get("X-Forwarded-For");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("X-Real-IP");
  if (realIp) return realIp.trim();

  // Fallback for direct connections (dev)
  const url = new URL(req.url);
  return url.hostname;
}
