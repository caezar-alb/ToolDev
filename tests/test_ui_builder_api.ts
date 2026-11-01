import { onRequestPost } from "../functions/api/ui-builder";

const originalFetch = globalThis.fetch;
const image = "data:image/png;base64,iVBORw0KGgo=";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function testInvalidImageIsRejectedBeforeGoogleCall() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Gemini should not be called for invalid image input");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate", image: "not-an-image" }),
    });

    const response = await onRequestPost({ request, env: { GEMINI_API: "test-key" } });
    const data = await response.json() as { error?: string };
    assert(response.status === 400, "Invalid image should return HTTP 400");
    assert(Boolean(data.error), "Invalid image should return a useful error");
    assert(calls === 0, "Invalid image must not reach Gemini");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testSecretIsRequired() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Gemini should not be called without a configured secret");
  };

  try {
    const origin = "https://tooldev.example";
    const request = new Request(origin + "/api/ui-builder", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate", image }),
    });

    const response = await onRequestPost({ request, env: {} });
    const data = await response.json() as { error?: string };
    assert(response.status === 503, "Missing GEMINI_API should return HTTP 503");
    assert(data.error?.includes("GEMINI_API"), "Missing secret message should name GEMINI_API");
    assert(calls === 0, "Gemini must not be called without a secret");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testGeminiGenerationAndSearchSources() {
  const captured: { requestHeaders: Headers | null; sentBody: Record<string, unknown> | null } = {
    requestHeaders: null,
    sentBody: null,
  };

  globalThis.fetch = async (_input, init) => {
    captured.requestHeaders = new Headers(init?.headers);
    captured.sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary: "Interface de teste.",
                    html: "<main><h1>Teste</h1></main>",
                    css: "body { margin: 0; }",
                    js: "",
                    assetNotes: ["Recurso ilustrativo."],
                  }),
                },
              ],
            },
            groundingMetadata: {
              groundingChunks: [
                {
                  web: {
                    title: "LottieFiles",
                    uri: "https://lottiefiles.com/",
                  },
                },
              ],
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
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "generate",
        image,
        prompt: "Adicione um personagem robótico animado.",
        webSearch: true,
      }),
    });

    const response = await onRequestPost({ request, env: { GEMINI_API: "test-gemini-secret" } });
    const data = await response.json() as {
      code?: { html?: string; css?: string; js?: string; summary?: string };
      sources?: Array<{ title: string; url: string }>;
      model?: string;
    };

    assert(response.status === 200, "Valid generation should return HTTP 200");
    assert(captured.requestHeaders?.get("x-goog-api-key") === "test-gemini-secret", "Gemini key must be sent only as a server-side request header");
    assert(captured.sentBody?.contents !== undefined, "Gemini request must contain the image and prompt");
    assert(Array.isArray(captured.sentBody?.tools), "Google Search should be enabled when requested");
    assert(data.code?.html?.includes("<h1>Teste</h1>"), "Generated HTML should be returned");
    assert(data.code?.css?.includes("margin"), "Generated CSS should be returned");
    assert(data.model === "gemini-3.8-flash", "The expected Gemini model should be used");
    assert(data.sources?.[0]?.url === "https://lottiefiles.com/", "Grounded web references should be returned");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testCrossOriginRequestIsRejected() {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Cross-origin call must not reach Gemini");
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

    const response = await onRequestPost({ request, env: { GEMINI_API: "test-key" } });
    assert(response.status === 403, "Cross-origin request should return HTTP 403");
    assert(calls === 0, "Cross-origin request must not reach Gemini");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

testInvalidImageIsRejectedBeforeGoogleCall()
  .then(testSecretIsRequired)
  .then(testCrossOriginRequestIsRejected)
  .then(testGeminiGenerationAndSearchSources)
  .then(() => console.log("UI Builder Gemini API tests passed"))
  .catch((error) => {
    console.error(error);
    throw error;
  });
