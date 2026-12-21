import assert from "node:assert/strict";
import { recordTokenUsage, type D1DatabaseLike } from "../functions/_shared/usage";


async function testAtomicQuotaReservationAndBrasiliaWindow() {
  let insertSql = "";
  let insertValues: Array<string | number | null> = [];
  const database: D1DatabaseLike = {
    prepare(sql: string) {
      return {
        bind(...values: Array<string | number | null>) {
          if (sql.includes("INSERT INTO usage_log")) { insertSql = sql; insertValues = values; }
          return this;
        },
        async first<T>() {
          if (sql.includes("INSERT INTO usage_log")) return { id: "reserved-id" } as T;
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
  assert.match(insertSql, /created_at >= \? AND created_at <= \?/);
  assert.equal(insertValues[6], "2026-12-21T03:00:00.000Z");
  assert.equal(insertValues[insertValues.length - 1], 10);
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
  assert.match(insertSql, /created_at >= \? AND created_at <= \?/);
  assert.match(countSql, /created_at >= \? AND created_at <= \?/);
  assert.equal(result.usage.resetAt, "2026-12-25T12:00:00.000Z");
}


async function testTwentyReservationAttemptsRespectEachQuota() {
  const { reserveLoggedUsage } = await import("../functions/_shared/usage");
  const now = new Date("2026-12-21T15:00:00.000Z");
  const rows: Array<{ id: string; userId: string; tool: string; createdAt: string }> = [];
  const database: D1DatabaseLike = {
    prepare(sql: string) {
      let values: Array<string | number | null> = [];
      return {
        bind(...args: Array<string | number | null>) { values = args; return this; },
        async first<T>() {
          if (sql.includes("INSERT INTO usage_log")) {
            const [id, userId, tool, createdAt] = values as string[];
            const limit = Number(values[values.length - 1]);
            const count = rows.filter((row) => {
              if (row.userId !== userId || row.tool !== tool) return false;
              if (tool === "proofloop") return Date.parse(row.createdAt) >= now.getTime() - 7 * 86400000;
              const rowDay = new Date(Date.parse(row.createdAt) - 3 * 3600000).toISOString().slice(0, 10);
              const currentDay = new Date(now.getTime() - 3 * 3600000).toISOString().slice(0, 10);
              return rowDay === currentDay;
            }).length;
            if (count >= limit) return null;
            rows.push({ id, userId, tool, createdAt });
            return { id } as T;
          }
          const userId = String(values[0]);
          const tool = String(values[1]);
          const countable = rows.filter((row) => {
            if (row.userId !== userId || row.tool !== tool) return false;
            if (tool === "proofloop") return Date.parse(row.createdAt) >= now.getTime() - 7 * 86400000;
            const rowDay = new Date(Date.parse(row.createdAt) - 3 * 3600000).toISOString().slice(0, 10);
            const currentDay = new Date(now.getTime() - 3 * 3600000).toISOString().slice(0, 10);
            return rowDay === currentDay;
          });
          return { used: countable.length, oldest_at: countable[0]?.createdAt ?? null } as T;
        },
      };
    },
  };

  for (const [tool, expectedAllowed] of [["error-explainer", 10], ["ui-builder", 2], ["proofloop", 1]] as const) {
    let allowed = 0;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const result = await reserveLoggedUsage(database, "test-user-" + tool, tool, now);
      if (result.allowed) allowed += 1;
    }
    assert.equal(allowed, expectedAllowed, tool + " must enforce its configured quota across 20 attempts");
  }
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
  await testTwentyReservationAttemptsRespectEachQuota();
  console.log("usage_log: OK");
}

void main();
