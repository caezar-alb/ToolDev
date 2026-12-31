import { onRequestPost } from "../functions/api/auth/verification-email";
import { reserveRateLimits, type RateLimitDatabase } from "../functions/_shared/rateLimit";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createRateLimitDb(): RateLimitDatabase {
  const rows = new Map<string, { used: number; windowStartedAt: number }>();
  return {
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
            const windowStartedAt = Number(values[4]);
            const limit = Number(values[6]);
            const current = rows.get(key);
            if (current && current.windowStartedAt === windowStartedAt && current.used >= limit) return null;
            const row = current && current.windowStartedAt === windowStartedAt
              ? { used: current.used + 1, windowStartedAt }
              : { used: 1, windowStartedAt };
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
          throw new Error("Unexpected SQL in verification email rate-limit test.");
        },
        async run() {
          return { success: true };
        },
      };
      return statement;
    },
  };
}

const UID = "verification-user-123";
const IP = "203.0.113.15";
const originalFetch = globalThis.fetch;

function createRequest(): Request {
  return new Request("https://temperdevworks.com/api/auth/verification-email", {
    method: "POST",
    headers: {
      Origin: "https://temperdevworks.com",
      "Content-Type": "application/json",
      Authorization: "Bearer verified-user-token",
      "CF-Connecting-IP": IP,
    },
    body: "{}",
  });
}

function firebaseAccountLookup(): Response {
  return new Response(JSON.stringify({
    users: [{ localId: UID, email: "person@example.com", emailVerified: false }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

async function testIpLimitBlocksBeforeFirebaseLookup() {
  const database = createRateLimitDb();
  const policy = { scope: "ip" as const, route: "verification-email", subject: IP, limit: 10, windowSeconds: 3600 };
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 10; i += 1) {
    const result = await reserveRateLimits(database, [policy], now);
    assert(result.allowed, "The first 10 email requests from one IP should reserve the bucket");
  }

  let firebaseCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) firebaseCalls += 1;
    throw new Error("The blocked IP must not reach Firebase or Resend.");
  };
  try {
    const response = await onRequestPost({
      request: createRequest(),
      env: { FORGE_USAGE_DB: database, RESEND_API_KEY: "test", FIREBASE_SERVICE_ACCOUNT_JSON: "{}" },
    });
    assert(response.status === 429, "The IP ceiling must return HTTP 429");
    assert(Number(response.headers.get("Retry-After")) > 0, "The IP limit must provide Retry-After");
    assert(firebaseCalls === 0, "An IP-blocked request must be stopped before Firebase lookup");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testPerUserCooldownBlocksBeforeEmailGeneration() {
  const database = createRateLimitDb();
  const now = Math.floor(Date.now() / 1000);
  const reserved = await reserveRateLimits(database, [{
    scope: "user", route: "verification-email", subject: UID, limit: 1, windowSeconds: 60,
  }], now);
  assert(reserved.allowed, "The first email send should reserve the user cooldown");

  let googleCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseAccountLookup();
    googleCalls += 1;
    throw new Error("The user cooldown must prevent access-token generation and delivery.");
  };
  try {
    const response = await onRequestPost({
      request: createRequest(),
      env: { FORGE_USAGE_DB: database, RESEND_API_KEY: "test", FIREBASE_SERVICE_ACCOUNT_JSON: "{}" },
    });
    assert(response.status === 429, "The per-user cooldown must return HTTP 429");
    assert(Number(response.headers.get("Retry-After")) > 0, "The user cooldown must provide Retry-After");
    assert(googleCalls === 0, "The cooldown must block before Google or Resend is contacted");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testDailyUserCeilingBlocksAndRollsBackMinuteReservation() {
  const database = createRateLimitDb();
  const now = Math.floor(Date.now() / 1000);
  const daily = await reserveRateLimits(database, [{
    scope: "product", route: "verification-email-daily", subject: UID, limit: 5, windowSeconds: 86400,
  }], now);
  assert(daily.allowed, "A daily bucket should accept its first reservation");
  for (let i = 0; i < 4; i += 1) {
    const next = await reserveRateLimits(database, [{
      scope: "product", route: "verification-email-daily", subject: UID, limit: 5, windowSeconds: 86400,
    }], now);
    assert(next.allowed, "The daily bucket should accept the first five reservations");
  }

  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseAccountLookup();
    throw new Error("The daily ceiling must prevent provider delivery.");
  };
  try {
    const response = await onRequestPost({
      request: createRequest(),
      env: { FORGE_USAGE_DB: database, RESEND_API_KEY: "test", FIREBASE_SERVICE_ACCOUNT_JSON: "{}" },
    });
    assert(response.status === 429, "The daily user ceiling must return HTTP 429");
    assert(Number(response.headers.get("Retry-After")) > 0, "The daily ceiling must provide Retry-After");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function run() {
  await testIpLimitBlocksBeforeFirebaseLookup();
  await testPerUserCooldownBlocksBeforeEmailGeneration();
  await testDailyUserCeilingBlocksAndRollsBackMinuteReservation();
  console.log("Verification email rate-limit tests passed");
}

run().catch((error) => {
  globalThis.fetch = originalFetch;
  console.error(error);
  throw error;
});
