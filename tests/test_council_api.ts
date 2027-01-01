import { getUserGroqApiKey, encryptUserApiKey } from "../functions/_shared/userAI";
import { getBrasiliaDayBounds, onRequestPost } from "../functions/api/council";

const originalFetch = globalThis.fetch;
const FIREBASE_UID = "verified-council-user";
const ENCRYPTION_KEY = "0000000000000000000000000000000000000000000000000000000000000000";
const VALID_PROJECT_DESCRIPTION = "Aplicativo para organizar tarefas. Equipes pequenas precisam de um sistema que reduz retrabalho e facilita o planejamento.";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createFakeDb(options: { used?: number; storedKey?: Record<string, string> | null } = {}) {
  const queries: string[] = [];
  const inserts: Array<Array<string | number | null>> = [];
  const rateRows = new Map<string, { used: number; windowStartedAt: number }>();
  return {
    queries,
    inserts,
    prepare(query: string) {
      queries.push(query);
      let values: Array<string | number | null> = [];
      const statement = {
        bind(...bound: Array<string | number | null>) {
          values = bound;
          return statement;
        },
        async first<T>() {
          if (query.includes("FROM user_ai_keys")) return (options.storedKey || null) as T | null;
          if (query.includes("COUNT(*)")) return ({ used: options.used || 0 }) as T;
          if (query.includes("INSERT INTO api_rate_limits")) {
            const key = String(values[0]);
            const windowStartedAt = Number(values[4]);
            const limit = Number(values[6]);
            const current = rateRows.get(key);
            if (current && current.windowStartedAt === windowStartedAt && current.used >= limit) return null;
            const row = current && current.windowStartedAt === windowStartedAt
              ? { used: current.used + 1, windowStartedAt }
              : { used: 1, windowStartedAt };
            rateRows.set(key, row);
            return { used: row.used, window_started_at: row.windowStartedAt } as T;
          }
          if (query.includes("UPDATE api_rate_limits SET used = used - 1")) {
            const key = String(values[0]);
            const windowStartedAt = Number(values[1]);
            const current = rateRows.get(key);
            if (current && current.windowStartedAt === windowStartedAt && current.used > 0) {
              current.used -= 1;
              return { used: current.used } as T;
            }
            return null;
          }
          return null;
        },
        async run() {
          inserts.push(values);
          return { success: true };
        },
      };
      return statement;
    },
  };
}

function firebaseLookup() {
  return new Response(JSON.stringify({ users: [{ localId: FIREBASE_UID, emailVerified: true }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function privacyLookup() {
  return new Response(JSON.stringify({
    fields: {
      privacyPolicyVersion: { stringValue: "2026-11-13-local-rewriter" },
      privacyPolicyAcceptedAt: { timestampValue: "2026-12-31T12:00:00.000Z" },
    },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

function request(body: unknown, token = "valid-firebase-token"): Request {
  const headers = new Headers({
    Origin: "https://tooldev.example",
    "Content-Type": "application/json",
  });
  if (token) headers.set("Authorization", "Bearer " + token);
  return new Request("https://tooldev.example/api/council", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function testMissingFirebaseTokenReturns401() {
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("No fetch should occur without a token");
  };
  try {
    const response = await onRequestPost({ request: request({ descricao: "Projeto" }, ""), env: { FORGE_USAGE_DB: createFakeDb() } });
    assert(response.status === 401, "A missing Firebase token must return HTTP 401");
    assert(fetchCalls === 0, "A missing Firebase token must not make external requests");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testEmptyDescriptionReturns400() {
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    groqCalls += 1;
    throw new Error("Groq must not be called for an empty description");
  };
  try {
    const response = await onRequestPost({ request: request({ descricao: "   ", tipo: null }), env: { FORGE_USAGE_DB: createFakeDb() } });
    assert(response.status === 400, "An empty project description must return HTTP 400");
    assert(groqCalls === 0, "An empty project description must not reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testOffTopicDescriptionReturns400BeforeCouncilAndDatabase() {
  const database = createFakeDb();
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    groqCalls += 1;
    throw new Error("Off-topic input must not reach Groq");
  };
  try {
    const response = await onRequestPost({
      request: request({
        descricao: "Por favor me ajude com o dever de casa e explique a resposta correta para esta atividade.",
        tipo: null,
      }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database },
    });
    const data = await response.json() as { error?: string };
    assert(response.status === 400, "Off-topic descriptions must return HTTP 400");
    assert(
      data.error === "O Council avalia exclusivamente projetos, ideias de produtos, sistemas ou códigos. Descreva o objetivo, o problema que resolve ou a estrutura do seu projeto para iniciar a deliberação.",
      "Off-topic descriptions must return the exact guidance message"
    );
    assert(groqCalls === 0, "Off-topic descriptions must not call Groq");
    assert(
      !database.queries.some((query) => query.includes("COUNT(*)") || query.includes("usage_log")),
      "Off-topic descriptions must not read or consume the daily Council product quota",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testDescriptionLongerThanLimitReturns400() {
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    throw new Error("Groq must not be called for an oversized description");
  };
  try {
    const response = await onRequestPost({
      request: request({ descricao: "a".repeat(1001), tipo: "software" }),
      env: { FORGE_USAGE_DB: createFakeDb() },
    });
    assert(response.status === 400, "A description longer than 1,000 characters must return HTTP 400");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testDailyLimitReturns429WithBrasiliaRenewal() {
  const database = createFakeDb({ used: 1 });
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    groqCalls += 1;
    throw new Error("The daily limit must be checked before Groq");
  };
  try {
    const response = await onRequestPost({
      request: request({
        descricao: VALID_PROJECT_DESCRIPTION,
        tipo: null,
      }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database },
    });
    const data = await response.json() as { error?: string; resetAt?: string; resetAtBrasilia?: string };
    assert(response.status === 429, "A previous Council use today must return HTTP 429");
    assert(data.error === "Você já usou o Salão do Júri hoje. Volte amanhã ou use sua própria chave Groq.", "Daily limit message must match the requested text");
    assert(Boolean(data.resetAt && data.resetAtBrasilia), "Daily limit response must include the renewal time");
    assert(groqCalls === 0, "A user at the daily limit must not call Groq");
    assert(database.inserts.length === 0, "A daily-limit response must not be logged");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testConcurrentCouncilRequestsReserveOnlyOneDailyQuota() {
  const database = createFakeDb();
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    groqCalls += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Análise concorrente concluída." } }],
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const [first, second] = await Promise.all([
      onRequestPost({ request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: "software" }), env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database } }),
      onRequestPost({ request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: "software" }), env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database } }),
    ]);
    const statuses = [first.status, second.status].sort((a, b) => a - b);
    assert(statuses[0] === 200 && statuses[1] === 429, "Concurrent daily Council requests must allow only one request");
    assert(groqCalls === 1, "The shared Groq key must only be called once for concurrent daily requests");
    assert(database.inserts.length === 1, "Only the successful call should be written to usage_log");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testBrasiliaCalendarDayBounds() {
  const bounds = getBrasiliaDayBounds(new Date("2026-12-28T02:45:00.000Z"));
  assert(bounds.start === "2026-12-27T03:00:00.000Z", "The local day should begin at midnight in Brasília");
  assert(bounds.end === "2026-12-28T03:00:00.000Z", "The usage window should reset at the next Brasília midnight");
  const afterMidnight = getBrasiliaDayBounds(new Date("2026-12-28T03:00:00.000Z"));
  assert(afterMidnight.start === bounds.end, "The daily limit should renew exactly at Brasília midnight");
  assert(afterMidnight.end === "2026-12-29T03:00:00.000Z", "The renewed limit should cover the following calendar day");
}

async function testSuccessfulResponseUsesGroqPromptAndLogsUsage() {
  const database = createFakeDb();
  const captured: { url: string; headers?: Headers; body?: Record<string, unknown> } = { url: "" };
  globalThis.fetch = async (input, init) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    captured.url = String(input);
    captured.headers = new Headers(init?.headers);
    captured.body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "## Caso\nProjeto de teste.\n\n## Depoimentos\n..." } }],
      usage: { prompt_tokens: 123, completion_tokens: 456, total_tokens: 579 },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const response = await onRequestPost({
      request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: "software" }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database },
    });
    const data = await response.json() as { resposta?: string };
    assert(response.status === 200, "A valid Groq response must return HTTP 200");
    assert(data.resposta?.includes("Projeto de teste"), "The response text must be returned to the frontend");
    assert(captured.url === "https://api.groq.com/openai/v1/chat/completions", "The Council must call the Groq chat completions endpoint");
    assert(captured.headers?.get("Authorization") === "Bearer server-groq-key", "The server Groq key must be used only in the server request");
    assert(captured.body?.model === "openai/gpt-oss-120b", "The requested model must be used");
    assert(captured.body?.max_tokens === 1500 && captured.body?.temperature === 0.5, "The model parameters must match the requested values");
    const messages = captured.body?.messages as Array<{ role: string; content: string }>;
    assert(messages[0]?.role === "system" && messages[0]?.content.includes("Você preside o Salão do Júri"), "The server-only prompt must be the system message");
    assert(messages[1]?.role === "user" && messages[1]?.content.includes("Aplicativo para organizar tarefas."), "The description must be sent in the user message");
    assert(messages[1]?.content.includes("Tipo informado: software"), "The selected project type must be passed as user context");
    assert(database.inserts.length === 1, "A successful platform-key call must be recorded once");
    assert(database.inserts[0][0] === FIREBASE_UID && database.inserts[0][1] === "council", "The verified UID and council tool id must be logged");
    assert(database.inserts[0][3] === 123 && database.inserts[0][4] === 456 && database.inserts[0][5] === 579, "The Groq token usage values must be logged");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testProvider429Returns503WithoutLogging() {
  const database = createFakeDb();
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    return new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
  };
  try {
    const response = await onRequestPost({
      request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: "outro" }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database },
    });
    const data = await response.json() as { error?: string };
    assert(response.status === 429, "Groq HTTP 429 must remain HTTP 429");
    assert(data.error === "Salão do Júri ocupado, tente em instantes", "The Groq busy message must match the requested text");
    assert(Number(response.headers.get("Retry-After")) >= 1, "Provider rate limits must expose Retry-After");
    assert(database.inserts.length === 0, "A provider rate limit must not write usage");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testUnformattedProviderResponseReturns502WithoutLogging() {
  const database = createFakeDb();
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    return new Response(JSON.stringify({ choices: [{ message: {} }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const response = await onRequestPost({
      request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: null }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database },
    });
    assert(response.status === 502, "A response without choices[0].message.content must return HTTP 502");
    assert(database.inserts.length === 0, "An unusable Groq response must not be logged");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testPersonalGroqKeyBypassesDailyQuotaAndLog() {
  const encrypted = await encryptUserApiKey("personal-groq-key", { USER_AI_KEYS_ENCRYPTION_KEY: ENCRYPTION_KEY }, FIREBASE_UID);
  const database = createFakeDb({
    storedKey: {
      provider: "groq",
      model: "qwen/qwen3.8-27b",
      encrypted_key: encrypted.encrypted,
      iv: encrypted.iv,
    },
  });
  let authorization: string | null = null;
  globalThis.fetch = async (input, init) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return firebaseLookup();
    if (String(input).includes("firestore.googleapis.com")) return privacyLookup();
    authorization = new Headers(init?.headers).get("Authorization");
    return new Response(JSON.stringify({ choices: [{ message: { content: "Resposta BYOK" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const response = await onRequestPost({
      request: request({ descricao: VALID_PROJECT_DESCRIPTION, tipo: "tecnologia" }),
      env: { GROQ_API_KEY: "server-groq-key", FORGE_USAGE_DB: database, USER_AI_KEYS_ENCRYPTION_KEY: ENCRYPTION_KEY },
    });
    assert(response.status === 200, "A user-owned Groq key must allow a successful Council call");
    assert(authorization === "Bearer personal-groq-key", "The user's decrypted Groq key must be used");
    assert(!database.queries.some((query) => query.includes("COUNT(*)")), "BYOK must bypass the shared daily quota");
    assert(database.inserts.length === 0, "BYOK use must not create a usage_log row");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testXaiKeyIsNotUsedAsGroqKey() {
  const encrypted = await encryptUserApiKey("personal-xai-key-material", { USER_AI_KEYS_ENCRYPTION_KEY: ENCRYPTION_KEY }, FIREBASE_UID);
  const database = createFakeDb({
    storedKey: {
      provider: "grok",
      model: "grok-4.7",
      encrypted_key: encrypted.encrypted,
      iv: encrypted.iv,
    },
  });
  const key = await getUserGroqApiKey(FIREBASE_UID, {
    FORGE_USAGE_DB: database,
    USER_AI_KEYS_ENCRYPTION_KEY: ENCRYPTION_KEY,
  });
  assert(key === null, "An xAI Grok key must not be used as a Groq key");
}

async function run() {
  await testMissingFirebaseTokenReturns401();
  await testEmptyDescriptionReturns400();
  await testOffTopicDescriptionReturns400BeforeCouncilAndDatabase();
  await testDescriptionLongerThanLimitReturns400();
  await testDailyLimitReturns429WithBrasiliaRenewal();
  await testConcurrentCouncilRequestsReserveOnlyOneDailyQuota();
  await testBrasiliaCalendarDayBounds();
  await testSuccessfulResponseUsesGroqPromptAndLogsUsage();
  await testProvider429Returns503WithoutLogging();
  await testUnformattedProviderResponseReturns502WithoutLogging();
  await testPersonalGroqKeyBypassesDailyQuotaAndLog();
  await testXaiKeyIsNotUsedAsGroqKey();
  console.log("Council API tests passed");
}

run().catch((error) => {
  console.error(error);
  throw error;
});
