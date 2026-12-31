import { onRequestDelete, onRequestGet } from "../functions/api/user-ai";
import type { RateLimitDatabase } from "../functions/_shared/rateLimit";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const originalFetch = globalThis.fetch;

function createBlockedDb() {
  let writes = 0;
  const db: RateLimitDatabase & {
    prepare(query: string): {
      bind(...values: Array<string | number | null>): any;
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
    getWrites(): number;
  } = {
    prepare(query: string) {
      let values: Array<string | number | null> = [];
      const statement = {
        bind(...bound: Array<string | number | null>) {
          values = bound;
          return statement;
        },
        async first<T>() {
          if (query.includes("INSERT INTO api_rate_limits")) {
            writes += 1;
            return null as T | null;
          }
          return null;
        },
        async run() {
          writes += 1;
          return { success: true };
        },
      };
      return statement;
    },
    getWrites: () => writes,
  };
  return db;
}

function authenticatedRequest(method: "GET" | "DELETE", origin = "https://temperdevworks.com") {
  return new Request("https://temperdevworks.com/api/user-ai", {
    method,
    headers: {
      Origin: origin,
      Authorization: "Bearer valid-test-token",
    },
  });
}

async function withAuthenticatedFirebaseFetch<T>(run: () => Promise<T>): Promise<T> {
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({
        users: [{ localId: "user-security-test", emailVerified: true }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected external request");
  };
  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testUserAiReadHasRateLimit() {
  await withAuthenticatedFirebaseFetch(async () => {
    const db = createBlockedDb();
    const response = await onRequestGet({
      request: authenticatedRequest("GET"),
      env: { FORGE_USAGE_DB: db },
    });
    assert(response.status === 429, "GET /api/user-ai must enforce its per-IP and per-user rate limits");
    assert(Number(response.headers.get("Retry-After")) > 0, "Rate-limited GET must include Retry-After");
    assert(db.getWrites() === 1, "Blocked GET must stop before table creation or data access");
  });
}

async function testUserAiDeleteHasRateLimit() {
  await withAuthenticatedFirebaseFetch(async () => {
    const db = createBlockedDb();
    const response = await onRequestDelete({
      request: authenticatedRequest("DELETE"),
      env: { FORGE_USAGE_DB: db },
    });
    assert(response.status === 429, "DELETE /api/user-ai must enforce its per-IP and per-user rate limits");
    assert(Number(response.headers.get("Retry-After")) > 0, "Rate-limited DELETE must include Retry-After");
    assert(db.getWrites() === 1, "Blocked DELETE must stop before deleting a stored key");
  });
}

async function testUserAiReadRejectsCrossOrigin() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Cross-origin request must be rejected before authentication");
  };
  try {
    const request = authenticatedRequest("GET", "https://attacker.example");
    const response = await onRequestGet({ request, env: {} });
    assert(response.status === 403, "Cross-origin GET must be rejected");
    assert(calls === 0, "Cross-origin GET must not trigger Firebase verification");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function run() {
  await testUserAiReadHasRateLimit();
  await testUserAiDeleteHasRateLimit();
  await testUserAiReadRejectsCrossOrigin();
  console.log("User AI management security tests passed");
}

run().catch((error) => {
  globalThis.fetch = originalFetch;
  console.error(error);
  throw error;
});
