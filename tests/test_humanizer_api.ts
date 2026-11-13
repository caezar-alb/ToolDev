import { onRequestPost } from "../functions/api/humanizer";

function createFakeUsageDb() {
  const createStatement = (): any => ({
    bind: (..._values: Array<string | number | null>) => createStatement(),
    first: async () => ({
      used: 1,
      window_started_at: Math.floor(Date.now() / 1000),
    }),
  });
  return { prepare: (_query: string) => createStatement() };
}

const originalFetch = globalThis.fetch;
const fakeUsageDb = createFakeUsageDb();
const origin = "https://tooldev.example";
const validText = "A tecnologia tem transformado a forma como as pessoas estudam, trabalham e se comunicam no dia a dia.";

function request(body: unknown, authenticated = true) {
  return new Request(origin + "/api/humanizer", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...(authenticated ? { Authorization: "Bearer test-firebase-token" } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function testHumanizerReturnsRewrittenText() {
  const original = validText;
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "test-user", emailVerified: true }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    groqCalls += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "A tecnologia vem mudando a maneira como estudamos, trabalhamos e nos comunicamos diariamente." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await onRequestPost({
      request: request({ text: original, style: "natural", guidance: "Mantenha a ideia central." }),
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    const data = await response.json() as { text?: string; usage?: { remaining: number }; error?: string };
    if (response.status !== 200 || !data.text) throw new Error("Expected rewritten text, received " + JSON.stringify(data));
    if (data.text === original) throw new Error("Test response should contain the rewritten text");
    if (!data.usage) throw new Error("Successful response must include usage information");
    if (groqCalls !== 1) throw new Error("Expected exactly one Groq request");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testLoginIsRequired() {
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("Unauthenticated request must not call external services");
  };

  try {
    const response = await onRequestPost({
      request: request({ text: validText, style: "natural" }, false),
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    if (response.status !== 401) throw new Error("Missing Firebase login must return HTTP 401");
    if (externalCalls !== 0) throw new Error("Unauthenticated request must not call Firebase or Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testShortTextIsRejectedBeforeExternalCalls() {
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("Invalid text must not call external services");
  };

  try {
    const response = await onRequestPost({
      request: request({ text: "Texto curto." }),
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    if (response.status !== 400) throw new Error("Text shorter than 30 characters must return HTTP 400");
    if (externalCalls !== 0) throw new Error("Invalid input must not call Firebase or Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testUnverifiedEmailIsRejected() {
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) {
      return new Response(JSON.stringify({ users: [{ localId: "unverified-user", emailVerified: false }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    groqCalls += 1;
    throw new Error("Unverified account must not reach Groq");
  };

  try {
    const response = await onRequestPost({
      request: request({ text: validText, style: "natural" }),
      env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeUsageDb },
    });
    if (response.status !== 401) throw new Error("Unverified email must return HTTP 401");
    if (groqCalls !== 0) throw new Error("Unverified account must not reach Groq");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

Promise.resolve()
  .then(testHumanizerReturnsRewrittenText)
  .then(testLoginIsRequired)
  .then(testShortTextIsRejectedBeforeExternalCalls)
  .then(testUnverifiedEmailIsRejected)
  .then(() => console.log("Humanizer API regression tests passed"))
  .catch((error) => {
    console.error(error);
    throw error;
  });
