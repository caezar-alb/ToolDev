import assert from "node:assert/strict";
import { recordTokenUsage, type D1DatabaseLike } from "../functions/_shared/usage";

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
  console.log("usage_log: OK");
}

void main();
