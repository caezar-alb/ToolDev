import { onRequestPost } from "../functions/api/humanizer";

const originalFetch = globalThis.fetch;
const origin = "https://tooldev.example";
const fakeDb = {
  prepare: () => {
    const statement = {
      bind: () => statement,
      first: async <T = Record<string, unknown>>() => ({
        used: 1,
        window_started_at: Math.floor(Date.now() / 1000),
      } as T),
      run: async () => ({}),
    };
    return statement;
  },
};
const text = "A tecnologia tem transformado a forma como as pessoas estudam, trabalham e se comunicam no dia a dia.";
function makeRequest(body: unknown, token = true) {
  return new Request(origin + "/api/humanizer", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer test-token" } : {}) }, body: JSON.stringify(body) });
}
async function run() {
  let groqCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("identitytoolkit.googleapis.com")) return new Response(JSON.stringify({ users: [{ localId: "test-user", emailVerified: true }] }), { status: 200 });
    groqCalls++;
    return new Response(JSON.stringify({ usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 }, choices: [{ message: { content: "A tecnologia vem modificando a maneira como estudamos, trabalhamos e nos comunicamos diariamente." } }] }), { status: 200 });
  };
  try {
    const response = await onRequestPost({ request: makeRequest({ text, style: "natural" }), env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeDb } });
    const data = await response.json() as { text?: string; error?: string; usage?: unknown };
    if (response.status !== 200 || !data.text || data.text === text || !data.usage || groqCalls !== 1) throw new Error("Groq humanizer integration failed: " + JSON.stringify(data));
  } finally { globalThis.fetch = originalFetch; }
  globalThis.fetch = async () => { throw new Error("Unauthenticated request must not call external services"); };
  try {
    const response = await onRequestPost({ request: makeRequest({ text }, false), env: { GROQ_API_KEY: "test-key", FORGE_USAGE_DB: fakeDb } });
    if (response.status !== 401) throw new Error("Unauthenticated humanizer request must return 401");
  } finally { globalThis.fetch = originalFetch; }
  console.log("Groq humanizer API tests passed");
}
void run();
