import {
  requireAppCheckWhenEnforced,
  verifyFirebaseIdToken,
  requirePrivacyAcceptanceWhenEnforced,
} from '../_shared/firebaseAuth';
import { DEFAULT_MODELS, encryptUserApiKey } from '../_shared/userAI';
import {
  getRateLimitClientIp, rateLimitHeaders, reserveRateLimits,
  type RateLimitDatabase, type RateLimitResult,
} from '../_shared/rateLimit';

type Provider = 'openai' | 'grok' | 'groq' | 'gemini' | 'claude';
type Statement = { bind(...values: unknown[]): Statement; first<T = Record<string, unknown>>(): Promise<T | null>; run(): Promise<unknown> };
type DB = RateLimitDatabase & { prepare(sql: string): Statement };
type Env = {
  FORGE_USAGE_DB?: DB;
  USER_AI_KEYS_ENCRYPTION_KEY?: string;
  APP_CHECK_ENFORCE?: string;
  PRIVACY_ACCEPTANCE_ENFORCE?: string;
};

function json(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  if (extraHeaders) new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  return new Response(JSON.stringify(body), { status, headers });
}
async function readTextLimited(request: Request, maxBytes: number): Promise<string> {
  const declaredLength = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error('BODY_TOO_LARGE');
  if (!request.body) throw new Error('INVALID_BODY');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); throw new Error('BODY_TOO_LARGE'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
async function ensureTable(db: DB) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS user_ai_keys (user_id TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK (provider IN ('openai','grok','groq','gemini','claude')), model TEXT NOT NULL, encrypted_key TEXT NOT NULL, iv TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
}
async function reserveManagementLimit(
  db: DB,
  request: Request,
  uid: string,
  operation: "read" | "delete",
): Promise<RateLimitResult> {
  const limits = operation === "delete"
    ? { ip: 5, user: 5 }
    : { ip: 30, user: 60 };
  return reserveRateLimits(db, [
    {
      scope: "ip",
      route: "user-ai-" + operation,
      subject: getRateLimitClientIp(request),
      limit: limits.ip,
      windowSeconds: 60,
    },
    {
      scope: "user",
      route: "user-ai-" + operation,
      subject: uid,
      limit: limits.user,
      windowSeconds: 60,
    },
  ]);
}
async function validateProviderKey(provider: Provider, apiKey: string): Promise<void> {
  let response: Response;
  if (provider === 'openai') {
    response = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + apiKey } });
  } else if (provider === 'grok') {
    response = await fetch('https://api.x.ai/v1/models', { headers: { Authorization: 'Bearer ' + apiKey } });
  } else if (provider === 'groq') {
    response = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + apiKey } });
  } else if (provider === 'gemini') {
    response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=' + encodeURIComponent(apiKey));
  } else {
    response = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' } });
  }
  if (response.ok) return;
  if (response.status === 401 || response.status === 403) throw new Error('O provedor recusou a chave. Confira se ela foi copiada corretamente e se está ativa.');
  if (response.status === 429) throw new Error('O provedor limitou temporariamente a validação. Aguarde um pouco e tente novamente.');
  if (response.status === 402) throw new Error('A conta do provedor precisa de créditos ou de uma forma de pagamento para usar a API.');
  throw new Error('Não foi possível validar a chave com esse provedor (HTTP ' + response.status + '). Confira a conta e tente novamente.');
}

export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Origem não autorizada.' }, 403);
  let uid: string | null;
  try { uid = await verifyFirebaseIdToken(request); } catch { return json({ error: 'Não foi possível validar sua sessão. Tente novamente.' }, 503); }
  if (!uid) return json({ error: 'Entre na TemperDevWorks para consultar sua conexão.' }, 401);
  try {
    if (!(await requireAppCheckWhenEnforced(request, env.APP_CHECK_ENFORCE))) return json({ error: 'Não foi possível validar a integridade desta sessão.' }, 403);
    if (!(await requirePrivacyAcceptanceWhenEnforced(request, uid, env.PRIVACY_ACCEPTANCE_ENFORCE))) return json({ error: 'Aceite a versão atual dos Termos de Uso e da Política de Privacidade para gerenciar suas chaves.' }, 403);
  } catch { return json({ error: 'Não foi possível validar os requisitos de segurança da conta agora.' }, 503); }
  if (!env.FORGE_USAGE_DB) return json({ error: 'O armazenamento de conexões não está disponível.' }, 503);
  let limit: RateLimitResult;
  try {
    limit = await reserveManagementLimit(env.FORGE_USAGE_DB, request, uid, "read");
  } catch {
    return json({ error: 'Não foi possível aplicar a proteção contra abuso.' }, 503);
  }
  if (!limit.allowed) {
    return json({ error: 'Muitas consultas de conexão em pouco tempo. Aguarde antes de tentar novamente.', retryAfterSeconds: limit.retryAfterSeconds }, 429, rateLimitHeaders(limit.retryAfterSeconds));
  }
  try {
    await ensureTable(env.FORGE_USAGE_DB);
    const row = await env.FORGE_USAGE_DB.prepare('SELECT provider, updated_at FROM user_ai_keys WHERE user_id = ?').bind(uid).first<{ provider: Provider; updated_at: string }>();
    return json({ connected: Boolean(row), provider: row?.provider, updatedAt: row?.updated_at });
  } catch {
    return json({ error: 'Não foi possível consultar sua conexão agora.' }, 503);
  }
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Origem não autorizada.' }, 403);
  if (!request.headers.get('Content-Type')?.toLowerCase().includes('application/json')) return json({ error: 'Envie os dados em JSON.' }, 415);
  if (!env.FORGE_USAGE_DB) return json({ error: 'O armazenamento de conexões não está disponível.' }, 503);

  let ipLimit;
  try {
    ipLimit = await reserveRateLimits(env.FORGE_USAGE_DB, [{
      scope: 'ip', route: 'ai-management', subject: getRateLimitClientIp(request), limit: 10, windowSeconds: 60,
    }]);
  } catch {
    return json({ error: 'Não foi possível aplicar a proteção contra abuso.' }, 503);
  }
  if (!ipLimit.allowed) {
    return json({ error: 'Muitas tentativas de conexão de chave. Aguarde antes de tentar novamente.', retryAfterSeconds: ipLimit.retryAfterSeconds }, 429, rateLimitHeaders(ipLimit.retryAfterSeconds));
  }

  let uid: string | null;
  try { uid = await verifyFirebaseIdToken(request); } catch { return json({ error: 'Não foi possível validar sua sessão. Tente novamente.' }, 503); }
  if (!uid) return json({ error: 'Entre na TemperDevWorks para conectar sua chave.' }, 401);
  try {
    if (!(await requireAppCheckWhenEnforced(request, env.APP_CHECK_ENFORCE))) return json({ error: 'Não foi possível validar a integridade desta sessão.' }, 403);
    if (!(await requirePrivacyAcceptanceWhenEnforced(request, uid, env.PRIVACY_ACCEPTANCE_ENFORCE))) return json({ error: 'Aceite a versão atual dos Termos de Uso e da Política de Privacidade para gerenciar suas chaves.' }, 403);
  } catch { return json({ error: 'Não foi possível validar os requisitos de segurança da conta agora.' }, 503); }

  let userLimit;
  try {
    userLimit = await reserveRateLimits(env.FORGE_USAGE_DB, [{
      scope: 'user', route: 'user-ai-key-validation', subject: uid, limit: 3, windowSeconds: 60,
    }]);
  } catch {
    return json({ error: 'Não foi possível aplicar a proteção contra abuso.' }, 503);
  }
  if (!userLimit.allowed) {
    return json({ error: 'Você validou chaves muitas vezes em pouco tempo. Aguarde antes de tentar novamente.', retryAfterSeconds: userLimit.retryAfterSeconds }, 429, rateLimitHeaders(userLimit.retryAfterSeconds));
  }

  if (!env.USER_AI_KEYS_ENCRYPTION_KEY) return json({ error: 'A proteção das chaves pessoais ainda não foi configurada no servidor.' }, 503);

  let rawBody: string;
  try { rawBody = await readTextLimited(request, 2048); }
  catch (error) {
    return json({ error: error instanceof Error && error.message === 'BODY_TOO_LARGE' ? 'A solicitação excede o limite permitido.' : 'Dados inválidos.' }, error instanceof Error && error.message === 'BODY_TOO_LARGE' ? 413 : 400);
  }
  let body: any;
  try { body = JSON.parse(rawBody); } catch { return json({ error: 'Dados inválidos.' }, 400); }
  const provider = body?.provider as Provider;
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  if (!['openai', 'grok', 'groq', 'gemini', 'claude'].includes(provider)) return json({ error: 'Selecione um provedor compatível.' }, 400);
  if (apiKey.length < 20 || apiKey.length > 500 || /\s/.test(apiKey)) return json({ error: 'A chave informada parece incompleta ou inválida.' }, 400);

  try {
    await validateProviderKey(provider, apiKey);
    const encrypted = await encryptUserApiKey(apiKey, env, uid);
    await ensureTable(env.FORGE_USAGE_DB);
    const updatedAt = new Date().toISOString();
    await env.FORGE_USAGE_DB.prepare('INSERT INTO user_ai_keys (user_id, provider, model, encrypted_key, iv, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET provider = excluded.provider, model = excluded.model, encrypted_key = excluded.encrypted_key, iv = excluded.iv, updated_at = excluded.updated_at')
      .bind(uid, provider, DEFAULT_MODELS[provider], encrypted.encrypted, encrypted.iv, updatedAt).run();
    return json({ connected: true, provider, updatedAt });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Não foi possível conectar essa chave.' }, 400);
  }
}

export async function onRequestDelete({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Origem não autorizada.' }, 403);
  let uid: string | null;
  try { uid = await verifyFirebaseIdToken(request); } catch { return json({ error: 'Não foi possível validar sua sessão. Tente novamente.' }, 503); }
  if (!uid) return json({ error: 'Entre na TemperDevWorks para remover sua chave.' }, 401);
  try {
    if (!(await requireAppCheckWhenEnforced(request, env.APP_CHECK_ENFORCE))) return json({ error: 'Não foi possível validar a integridade desta sessão.' }, 403);
    if (!(await requirePrivacyAcceptanceWhenEnforced(request, uid, env.PRIVACY_ACCEPTANCE_ENFORCE))) return json({ error: 'Aceite a versão atual dos Termos de Uso e da Política de Privacidade para gerenciar suas chaves.' }, 403);
  } catch { return json({ error: 'Não foi possível validar os requisitos de segurança da conta agora.' }, 503); }
  if (!env.FORGE_USAGE_DB) return json({ error: 'O armazenamento de conexões não está disponível.' }, 503);
  let limit: RateLimitResult;
  try {
    limit = await reserveManagementLimit(env.FORGE_USAGE_DB, request, uid, "delete");
  } catch {
    return json({ error: 'Não foi possível aplicar a proteção contra abuso.' }, 503);
  }
  if (!limit.allowed) {
    return json({ error: 'Muitas tentativas de remoção de chave em pouco tempo. Aguarde antes de tentar novamente.', retryAfterSeconds: limit.retryAfterSeconds }, 429, rateLimitHeaders(limit.retryAfterSeconds));
  }
  try {
    await ensureTable(env.FORGE_USAGE_DB);
    await env.FORGE_USAGE_DB.prepare('DELETE FROM user_ai_keys WHERE user_id = ?').bind(uid).run();
    return json({ connected: false });
  } catch {
    return json({ error: 'Não foi possível remover sua chave agora.' }, 503);
  }
}
