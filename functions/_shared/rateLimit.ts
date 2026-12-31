export type RateLimitScope = "user" | "ip" | "global" | "product";

export interface RateLimitPolicy {
  scope: RateLimitScope;
  route: string;
  subject: string;
  limit: number;
  windowSeconds: number;
  /** Optional fixed window anchor, in Unix seconds (used for Brasília calendar days). */
  windowStartedAt?: number;
}

interface RateLimitRow {
  used: number;
  window_started_at: number;
}

interface RateLimitStatement {
  bind(...values: Array<string | number | null>): RateLimitStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface RateLimitDatabase {
  prepare(query: string): RateLimitStatement;
}

export interface RateLimitReservation {
  bucketKey: string;
  windowStartedAt: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  blockedScope?: RateLimitScope;
  reservations: RateLimitReservation[];
}

const RESERVE_SQL = [
  "INSERT INTO api_rate_limits (bucket_key, scope, route, subject_hash, used, window_started_at, updated_at)",
  "VALUES (?, ?, ?, ?, 1, ?, ?)",
  "ON CONFLICT(bucket_key) DO UPDATE SET",
  "used = CASE WHEN excluded.window_started_at <> api_rate_limits.window_started_at THEN 1 ELSE api_rate_limits.used + 1 END,",
  "window_started_at = excluded.window_started_at,",
  "updated_at = excluded.updated_at",
  "WHERE excluded.window_started_at <> api_rate_limits.window_started_at OR api_rate_limits.used < ?",
  "RETURNING used, window_started_at",
].join(" ");

const REFUND_SQL = [
  "UPDATE api_rate_limits SET used = used - 1",
  "WHERE bucket_key = ? AND window_started_at = ? AND used > 0",
  "RETURNING used",
].join(" ");

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Trust only the edge-provided Cloudflare client IP, never arbitrary X-Forwarded-For. */
export function getRateLimitClientIp(request: Request): string {
  const value = request.headers.get("CF-Connecting-IP")?.trim() || "";
  if (!value || value.length > 64 || /[\s,;]/.test(value)) return "unknown";
  return value;
}

export async function reserveRateLimits(
  database: RateLimitDatabase,
  policies: RateLimitPolicy[],
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<RateLimitResult> {
  const reservations: RateLimitReservation[] = [];

  for (const policy of policies) {
    if (
      !Number.isSafeInteger(policy.limit) || policy.limit < 1 ||
      !Number.isSafeInteger(policy.windowSeconds) || policy.windowSeconds < 1 ||
      !policy.subject || !policy.route
    ) {
      throw new Error("INVALID_RATE_LIMIT_POLICY");
    }

    const subjectHash = await sha256Hex(policy.subject);
    const bucketKey = await sha256Hex(policy.scope + ":" + policy.route + ":" + subjectHash);
    const windowStartedAt = policy.windowStartedAt
      ?? Math.floor(nowSeconds / policy.windowSeconds) * policy.windowSeconds;

    const row = await database.prepare(RESERVE_SQL)
      .bind(bucketKey, policy.scope, policy.route, subjectHash, windowStartedAt, nowSeconds, policy.limit)
      .first<RateLimitRow>();

    if (!row) {
      await releaseRateLimitReservations(database, reservations);
      const retryAfterSeconds = Math.max(1, windowStartedAt + policy.windowSeconds - nowSeconds);
      return { allowed: false, retryAfterSeconds, blockedScope: policy.scope, reservations: [] };
    }

    reservations.push({
      bucketKey,
      windowStartedAt: Number(row.window_started_at),
      windowSeconds: policy.windowSeconds,
    });
  }

  return { allowed: true, retryAfterSeconds: 0, reservations };
}

/** Compensation is window-bound, so late failures cannot decrement a newer window. */
export async function releaseRateLimitReservations(
  database: RateLimitDatabase,
  reservations: RateLimitReservation[],
): Promise<void> {
  for (const reservation of [...reservations].reverse()) {
    try {
      await database.prepare(REFUND_SQL)
        .bind(reservation.bucketKey, reservation.windowStartedAt)
        .first<{ used: number }>();
    } catch {
      // Keep the original decision if a compensation query itself fails.
    }
  }
}

export function rateLimitHeaders(retryAfterSeconds: number): HeadersInit {
  return { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) };
}

export function providerRetryAfterSeconds(headers: Headers, fallback = 60): number {
  const retryAfter = headers.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(3600, Math.ceil(seconds));
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.min(3600, Math.max(1, Math.ceil((date - Date.now()) / 1000)));
  }

  const reset = headers.get("x-ratelimit-reset-requests");
  if (reset) {
    const match = reset.trim().match(/^(\d+(?:\.\d+)?)(ms|s|m)$/i);
    if (match) {
      const amount = Number(match[1]);
      const seconds = match[2].toLowerCase() === "ms" ? amount / 1000
        : match[2].toLowerCase() === "m" ? amount * 60 : amount;
      if (Number.isFinite(seconds) && seconds > 0) return Math.min(3600, Math.max(1, Math.ceil(seconds)));
    }
  }
  return fallback;
}
