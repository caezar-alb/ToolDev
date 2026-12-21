import { onRequestPost } from "../functions/api/ui-builder";

const originalFetch = globalThis.fetch;
const image = "data:image/png;base64,iVBORw0KGgo=";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createFakeUsageDb() {
  const createStatement = (query: string): any => ({
    bind: (..._values: Array<string | number | null>) => createStatement(query),
    first: async () => query.includes("INSERT INTO usage_log")
      ? { id: "test-reservation-id" }
      : { used: 1, oldest_at: new Date().toISOString() },
    run: async () => ({}),
  });
  return {
    prepare: (query: string) => createStatement(query),
  };
}

const fakeUsageDb = createFakeUsageDb();

async function testInvalidImageIsRejectedBeforeGroqCall() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Groq should not be called for invalid image input");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: "forge_device=test-device-id-1234567890" },
      body: JSON.stringify({ action: "generate", image: "not-an-image" }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = await response.json() as { error?: string };
    assert(response.status === 400, "Invalid image should return HTTP 400");
    assert(Boolean(data.error), "Invalid image should return a useful error");
    assert(calls === 0, "Invalid image must not reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testSecretIsRequired() {
  let aiCalls = 0;
  let reservationAttempts = 0;
  const noProviderDb = {
    prepare(query: string) {
      return {
        bind(..._values: Array<string | number | null>) { return this; },
        async first() {
          if (query.includes("INSERT INTO usage_log")) { reservationAttempts += 1; return { id: "unexpected-reservation" }; }
          return null;
        },
        async run() { return {}; },
      };
    },
  };
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "test-firebase-user", emailVerified: true }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    aiCalls += 1;
    throw new Error("No AI provider should be called without a configured secret");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer test-firebase-token",
        Cookie: "forge_device=test-device-id-1234567890",
      },
      body: JSON.stringify({ action: "generate", image }),
    });

    const response = await onRequestPost({
      request,
      env: { FORGE_USAGE_DB: noProviderDb },
    });
    const data = await response.json() as { error?: string };
    assert(response.status === 503, "Without a user key or ForgeDev fallback, generation should return HTTP 503");
    assert(data.error?.includes("IA padrão da ForgeDev"), "Missing provider message should explain that no AI is configured");
    assert(aiCalls === 0, "No AI provider should be called without a configured key");
    assert(reservationAttempts === 0, "A missing AI provider must not reserve or consume a generation");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testFirebaseLoginIsRequired() {
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("No external request should occur without a Firebase token");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate", mode: "faithful", image }),
    });
    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = await response.json() as { error?: string };
    assert(response.status === 401, "UI Builder must reject generation without Firebase login");
    assert(data.error?.includes("Entre na sua conta"), "Login requirement should be clear");
    assert(externalCalls === 0, "Unauthenticated UI generation must not contact Firebase or Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testUnverifiedEmailCannotGenerate() {
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "unverified-user", emailVerified: false }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    groqCalls += 1;
    throw new Error("Groq must not be called for an unverified account");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer unverified-firebase-token",
      },
      body: JSON.stringify({ action: "generate", mode: "faithful", image }),
    });
    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    assert(response.status === 401, "Unverified email must return HTTP 401");
    assert(groqCalls === 0, "Unverified account must never reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testGroqVisionGeneration() {
  const captured: { authorization?: string | null; sentBody?: Record<string, unknown> } = {};

  globalThis.fetch = async (_input, init) => {
    if (String(_input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "test-firebase-user", emailVerified: true }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    const headers = new Headers(init?.headers);
    captured.authorization = headers.get("Authorization");
    captured.sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;

    return new Response(
      JSON.stringify({
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Interface de teste.",
                html: "<main><h1>Teste</h1></main>",
                css: "body { margin: 0; }",
                js: "",
                assetNotes: ["Recurso ilustrativo."],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        Authorization: "Bearer test-firebase-token",
        Cookie: "forge_device=test-device-id-1234567890",
      },
      body: JSON.stringify({
        action: "generate",
        mode: "custom",
        image,
        prompt: "Adicione um personagem robótico animado.",
      }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-groq-secret", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = await response.json() as {
      code?: { html?: string; css?: string; js?: string; summary?: string };
      model?: string;
      usage?: { limit: number; used: number; remaining: number };
    };

    assert(response.status === 200, "Valid generation should return HTTP 200");
    assert(captured.authorization === "Bearer test-groq-secret", "Groq key must be sent only as a server-side Bearer token");
    assert(captured.sentBody?.model === "qwen/qwen3.8-27b", "The vision Qwen model should be used");
    const responseFormat = captured.sentBody?.response_format as Record<string, unknown>;
    assert(responseFormat?.type === "json_schema", "The UI Builder should require structured JSON output");
    assert((responseFormat?.json_schema as Record<string, unknown>)?.strict === true, "The output schema should use strict validation");
    assert(Array.isArray(captured.sentBody?.messages), "Groq request must contain messages");

    const messages = captured.sentBody?.messages as Array<Record<string, unknown>>;
    const userMessage = messages[1];
    const parts = userMessage.content as Array<Record<string, unknown>>;
    assert(parts.some((part) => part.type === "image_url"), "Groq request must contain the uploaded image");
    assert(parts.some((part) => part.type === "text" && String(part.text).includes("personagem robótico")), "Custom prompt should be included");

    assert(data.code?.html?.includes("<h1>Teste</h1>"), "Generated HTML should be returned");
    assert(data.code?.css?.includes("margin"), "Generated CSS should be returned");
    assert(data.model === "qwen/qwen3.8-27b", "The expected Groq model should be returned");
    assert(data.usage?.limit === 2, "The usage response should expose the two-generation daily limit");
    assert(data.usage?.remaining === 1, "The first request should leave one use");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testCrossOriginRequestIsRejected() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Cross-origin call must not reach Groq");
  };

  try {
    const request = new Request("https://tooldev.example/api/ui-builder", {
      method: "POST",
      headers: {
        Origin: "https://attacker.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "generate", image }),
    });

    const response = await onRequestPost({
      request,
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    assert(response.status === 403, "Cross-origin request should return HTTP 403");
    assert(calls === 0, "Cross-origin request must not reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

testInvalidImageIsRejectedBeforeGroqCall()
  .then(testSecretIsRequired)
  .then(testCrossOriginRequestIsRejected)
  .then(testFirebaseLoginIsRequired)
  .then(testUnverifiedEmailCannotGenerate)
  .then(testGroqVisionGeneration)
  .then(() => console.log("UI Builder Groq API tests passed"))
  .catch((error) => {
    console.error(error);
    throw error;
  });
