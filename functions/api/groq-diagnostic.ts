import { verifyFirebaseIdToken } from "../_shared/firebaseAuth";

type Env = { GROQ_API_KEY?: string };
type Obj = Record<string, unknown>;

const MODEL = "qwen/qwen3.8-27b";

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Verifies the production Groq binding without creating a completion or
 * touching the TemperDevWorks usage counter. The API key is never returned or logged.
 */
export async function onRequestGet(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");

  if (origin && origin !== new URL(request.url).origin) {
    return reply({ error: "Origem não autorizada." }, 403);
  }

  let firebaseUid: string | null;
  try {
    firebaseUid = await verifyFirebaseIdToken(request);
  } catch {
    return reply({ error: "Não foi possível validar sua sessão Firebase agora." }, 503);
  }
  if (!firebaseUid) return reply({ error: "Entre na sua conta para executar o diagnóstico." }, 401);

  const apiKey = env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return reply({ ok: false, code: "MISSING_SECRET", providerStatus: null, modelAvailable: null });
  }

  let response: Response;
  try {
    response = await fetch("https://api.groq.com/openai/v1/models", {
      method: "GET",
      headers: {
        Authorization: "Bearer " + apiKey,
        Accept: "application/json",
      },
    });
  } catch {
    return reply({ ok: false, code: "PROVIDER_UNREACHABLE", providerStatus: null, modelAvailable: null });
  }

  const data = await response.json().catch(() => null) as { data?: Obj[] } | null;
  if (!response.ok) {
    return reply({ ok: false, code: "PROVIDER_REJECTED", providerStatus: response.status, modelAvailable: null });
  }

  const modelAvailable = Array.isArray(data?.data)
    && data.data.some((item) => item && item.id === MODEL);

  return reply({
    ok: true,
    code: "OK",
    providerStatus: response.status,
    modelAvailable,
  });
}
