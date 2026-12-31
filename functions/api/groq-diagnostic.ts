import {
  requireAppCheckWhenEnforced,
  verifyFirebaseIdToken,
  requirePrivacyAcceptanceWhenEnforced,
} from "../_shared/firebaseAuth";
import {
  getRateLimitClientIp, providerRetryAfterSeconds, rateLimitHeaders, reserveRateLimits,
  type RateLimitDatabase,
} from "../_shared/rateLimit";

type Env = { GROQ_API_KEY?: string; APP_CHECK_ENFORCE?: string;
  PRIVACY_ACCEPTANCE_ENFORCE?: string; FORGE_USAGE_DB?: RateLimitDatabase };
type Obj = Record<string, unknown>;

const MODEL = "qwen/qwen3.8-27b";

function reply(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (extraHeaders) new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  return new Response(JSON.stringify(body), { status, headers });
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

  if (!env.FORGE_USAGE_DB) return reply({ error: "O armazenamento de proteção de uso não está configurado." }, 503);

  let ipLimit;
  try {
    ipLimit = await reserveRateLimits(env.FORGE_USAGE_DB, [{
      scope: "ip", route: "ai-management", subject: getRateLimitClientIp(request), limit: 10, windowSeconds: 60,
    }]);
  } catch {
    return reply({ error: "Não foi possível aplicar a proteção contra abuso." }, 503);
  }
  if (!ipLimit.allowed) {
    return reply(
      { error: "Muitos diagnósticos em pouco tempo. Aguarde antes de tentar novamente.", retryAfterSeconds: ipLimit.retryAfterSeconds },
      429,
      rateLimitHeaders(ipLimit.retryAfterSeconds),
    );
  }

  let firebaseUid: string | null;
  try {
    firebaseUid = await verifyFirebaseIdToken(request);
  } catch {
    return reply({ error: "Não foi possível validar sua sessão Firebase agora." }, 503);
  }
  if (!firebaseUid) return reply({ error: "Entre na sua conta para executar o diagnóstico." }, 401);

  try {
    if (!(await requireAppCheckWhenEnforced(request, env.APP_CHECK_ENFORCE))) {
      return reply({ error: "Não foi possível validar a integridade desta sessão. Atualize a página e tente novamente." }, 403);
    }
    if (!(await requirePrivacyAcceptanceWhenEnforced(request, firebaseUid, env.PRIVACY_ACCEPTANCE_ENFORCE))) {
      return reply({ error: "Aceite a versão atual dos Termos de Uso e da Política de Privacidade para executar o diagnóstico." }, 403);
    }
  } catch {
    return reply({ error: "Não foi possível validar os requisitos de segurança da conta agora." }, 503);
  }

  let userLimit;
  try {
    userLimit = await reserveRateLimits(env.FORGE_USAGE_DB, [{
      scope: "user", route: "groq-diagnostic", subject: firebaseUid, limit: 3, windowSeconds: 60,
    }]);
  } catch {
    return reply({ error: "Não foi possível aplicar a proteção contra abuso." }, 503);
  }
  if (!userLimit.allowed) {
    return reply(
      { error: "Você executou diagnósticos muitas vezes em pouco tempo. Aguarde antes de tentar novamente.", retryAfterSeconds: userLimit.retryAfterSeconds },
      429,
      rateLimitHeaders(userLimit.retryAfterSeconds),
    );
  }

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
  if (response.status === 429) {
    const retryAfterSeconds = providerRetryAfterSeconds(response.headers);
    return reply(
      { ok: false, code: "PROVIDER_RATE_LIMITED", providerStatus: 429, modelAvailable: null, retryAfterSeconds },
      429,
      rateLimitHeaders(retryAfterSeconds),
    );
  }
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
