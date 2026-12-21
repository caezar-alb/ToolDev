import assert from "node:assert/strict";
import { recordTokenUsage, type D1DatabaseLike } from "../functions/_shared/usage";


async function testAtomicQuotaReservationAndBrasiliaWindow() {
  let lastSql = "";
  let lastValues: Array<string | number | null> = [];
  const database: D1DatabaseLike = {
    prepare(sql: string) {
      lastSql = sql;
      return {
        bind(...values: Array<string | number | null>) { lastValues = values; return this; },
        async first<T>() {
          if (lastSql.includes("INSERT INTO usage_log")) return { id: "reserved-id" } as T;
          return { used: 1, oldest_at: "2026-12-21T12:00:00.000Z" } as T;
        },
      };
    },
  };
  const { reserveLoggedUsage } = await import("../functions/_shared/usage");
  const result = await reserveLoggedUsage(database, "firebase-user-123", "error-explainer", new Date("2026-12-21T15:00:00.000Z"));
  assert.equal(result.allowed, true);
  assert.equal(result.reservationId, "reserved-id");
  assert.equal(result.usage.limit, 10);
  assert.equal(result.usage.used, 1);
  assert.equal(result.usage.remaining, 9);
  assert.match(lastSql, /date\(datetime\(created_at\), '-3 hours'\)/);
  assert.equal(lastValues[lastValues.length - 1], 10);
}

async function testWeeklyProofLoopQuota() {
  let insertSql = "";
  let countSql = "";
  const database: D1DatabaseLike = {
    prepare(sql: string) {
      if (sql.includes("INSERT INTO usage_log")) insertSql = sql;
      if (sql.includes("SELECT COUNT(*)")) countSql = sql;
      return {
        bind(..._values: Array<string | number | null>) { return this; },
        async first<T>() {
          if (sql.includes("INSERT INTO usage_log")) return null;
          return { used: 1, oldest_at: "2026-12-18T12:00:00.000Z" } as T;
        },
      };
    },
  };
  const { reserveLoggedUsage } = await import("../functions/_shared/usage");
  const result = await reserveLoggedUsage(database, "firebase-user-123", "proofloop", new Date("2026-12-21T15:00:00.000Z"));
  assert.equal(result.allowed, false);
  assert.equal(result.usage.limit, 1);
  assert.equal(result.usage.remaining, 0);
  assert.match(insertSql, /julianday\(created_at\) >= julianday\(\?\) - 7/);
  assert.match(countSql, /julianday\(created_at\) >= julianday\(\?\) - 7/);
  assert.equal(result.usage.resetAt, "2026-12-25T12:00:00.000Z");
}

async function main() {
  let query = "";
  let values: Array<string | number | null> = [];
  let writes = 0;
  const database: D1DatabaseLike = {
    prepare(sql: string) {
      query = sql;
      return {
        bind(...args: Array<string | number | null>) {
          values = args;
          return this;
        },
        async first<T>() { return null as T | null; },
        async run() { writes += 1; return {}; },
      };
    },
  };

  await recordTokenUsage(database, "firebase-user-123", "error-explainer", {
    prompt_tokens: 120,
    completion_tokens: 80,
    total_tokens: 200,
  });

  assert.match(query, /INSERT INTO usage_log/);
  assert.equal(values.length, 7);
  assert.equal(typeof values[0], "string");
  assert.equal(values[1], "firebase-user-123");
  assert.equal(values[2], "error-explainer");
  assert.equal(typeof values[3], "string");
  assert.deepEqual(values.slice(4), [120, 80, 200]);
  assert.equal(writes, 1);

  await assert.rejects(() => recordTokenUsage(database, "firebase-user-123", "error-explainer", {
    prompt_tokens: -1,
    completion_tokens: 80,
    total_tokens: 79,
  }));
  assert.equal(writes, 1);
  await testAtomicQuotaReservationAndBrasiliaWindow();
  await testWeeklyProofLoopQuota();
  console.log("usage_log: OK");
}

void main();
