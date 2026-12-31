import {
  getRateLimitClientIp,
  providerRetryAfterSeconds,
  reserveRateLimits,
  type RateLimitDatabase,
} from "../functions/_shared/rateLimit";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createRateLimitDb(): RateLimitDatabase & {
  rows: Map<string, { used: number; windowStartedAt: number; subjectHash: string }>;
} {
  const rows = new Map<string, { used: number; windowStartedAt: number; subjectHash: string }>();
  return {
    rows,
    prepare(query: string) {
      let values: Array<string | number | null> = [];
      const statement = {
        bind(...bound: Array<string | number | null>) {
          values = bound;
          return statement;
        },
        async first<T>() {
          if (query.includes("INSERT INTO api_rate_limits")) {
            const key = String(values[0]);
            const subjectHash = String(values[3]);
            const windowStartedAt = Number(values[4]);
            const limit = Number(values[6]);
            const current = rows.get(key);
            if (current && current.windowStartedAt === windowStartedAt && current.used >= limit) return null;
            const row = current && current.windowStartedAt === windowStartedAt
              ? { ...current, used: current.used + 1 }
              : { used: 1, windowStartedAt, subjectHash };
            rows.set(key, row);
            return { used: row.used, window_started_at: row.windowStartedAt } as T;
          }
          if (query.includes("UPDATE api_rate_limits SET used = used - 1")) {
            const key = String(values[0]);
            const windowStartedAt = Number(values[1]);
            const current = rows.get(key);
            if (!current || current.windowStartedAt !== windowStartedAt || current.used < 1) return null;
            current.used -= 1;
            return { used: current.used } as T;
          }
          throw new Error("Unexpected SQL in rate-limit test: " + query);
        },
        async run() {
          return { success: true };
        },
      };
      return statement;
    },
  };
}

async function testConcurrentRequestsCannotExceedBucketLimit() {
  const db = createRateLimitDb();
  const policy = { scope: "global" as const, route: "groq-shared", subject: "platform-key", limit: 2, windowSeconds: 60 };
  const results = await Promise.all(Array.from({ length: 12 }, () => reserveRateLimits(db, [policy], 1_800_000_000)));
  assert(results.filter((result) => result.allowed).length === 2, "Concurrent requests must never exceed a bucket limit");
  assert(results.filter((result) => !result.allowed).length === 10, "Every request above the limit must be rejected");
}

async function testPartialReservationIsRolledBack() {
  const db = createRateLimitDb();
  const now = 1_800_000_000;
  const first = await reserveRateLimits(db, [
    { scope: "user", route: "council", subject: "alice", limit: 1, windowSeconds: 60 },
    { scope: "ip", route: "ai-all", subject: "203.0.113.10", limit: 1, windowSeconds: 60 },
  ], now);
  assert(first.allowed, "The first user from an IP should pass");

  const blocked = await reserveRateLimits(db, [
    { scope: "user", route: "council", subject: "bob", limit: 1, windowSeconds: 60 },
    { scope: "ip", route: "ai-all", subject: "203.0.113.10", limit: 1, windowSeconds: 60 },
  ], now);
  assert(!blocked.allowed && blocked.blockedScope === "ip", "The shared IP bucket should block the next user");
  const bobOnDifferentIp = await reserveRateLimits(db, [
    { scope: "user", route: "council", subject: "bob", limit: 1, windowSeconds: 60 },
    { scope: "ip", route: "ai-all", subject: "203.0.113.11", limit: 1, windowSeconds: 60 },
  ], now);
  assert(bobOnDifferentIp.allowed, "A blocked partial reservation must be rolled back for the user bucket");
}

async function testWindowResetAndHashedSubjects() {
  const db = createRateLimitDb();
  const policy = { scope: "ip" as const, route: "ai-all", subject: "203.0.113.25", limit: 1, windowSeconds: 60 };
  const first = await reserveRateLimits(db, [policy], 1_800_000_000);
  const blocked = await reserveRateLimits(db, [policy], 1_800_000_010);
  const nextWindow = await reserveRateLimits(db, [policy], 1_800_000_060);
  assert(first.allowed && !blocked.allowed && nextWindow.allowed, "A bucket must reset at the next fixed window");
  const [row] = [...db.rows.values()];
  assert(Boolean(row) && row.subjectHash !== policy.subject, "Raw IP addresses must not be stored in the bucket table");
}

async function testCloudflareIpHeaderIsPreferred() {
  const request = new Request("https://temperdevworks.com/api/council", {
    headers: { "CF-Connecting-IP": "203.0.113.40", "X-Forwarded-For": "198.51.100.1" },
  });
  assert(getRateLimitClientIp(request) === "203.0.113.40", "The Cloudflare edge IP header should be the trusted source");
  assert(getRateLimitClientIp(new Request("https://temperdevworks.com")) === "unknown", "Missing edge IP should fail into a shared unknown bucket");
}

function testProviderRetryAfterHeaders() {
  assert(providerRetryAfterSeconds(new Headers({ "Retry-After": "7" })) === 7, "Retry-After seconds should be parsed");
  assert(providerRetryAfterSeconds(new Headers({ "x-ratelimit-reset-requests": "1.5s" })) === 2, "Groq reset durations should be parsed");
  assert(providerRetryAfterSeconds(new Headers(), 45) === 45, "A documented fallback should be used when the provider omits reset headers");
}

async function run() {
  await testConcurrentRequestsCannotExceedBucketLimit();
  await testPartialReservationIsRolledBack();
  await testWindowResetAndHashedSubjects();
  await testCloudflareIpHeaderIsPreferred();
  testProviderRetryAfterHeaders();
  console.log("Server-side rate-limit tests passed");
}

run().catch((error) => {
  console.error(error);
  throw error;
});
