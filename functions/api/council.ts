import { getUserGroqApiKey } from "../_shared/userAI";
import { verifyFirebaseIdToken } from "../_shared/firebaseAuth";
import { PROMPT_JURI } from "../_shared/councilPrompt";
import { INVALID_PROJECT_INPUT_MESSAGE, isValidProjectInput } from "../../shared/councilInput";

type D1Statement = {
  bind(...values: Array<string | number | null>): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success?: boolean }>;
};
type D1Database = { prepare(query: string): D1Statement };
type Env = {
  FORGE_USAGE_DB?: D1Database;
  GROQ_API_KEY?: string;
  USER_AI_KEYS_ENCRYPTION_KEY?: string;
};
type JsonObject = Record<string, unknown>;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";
const DAILY_LIMIT_MESSAGE = "Você já usou o Salão do Júri hoje. Volte amanhã ou use sua própria chave Groq.";
const PROJECT_TYPES = new Set(["software", "negocio", "tecnologia", "outro"]);
const BRASILIA_TIME_ZONE = "America/Sao_Paulo";
const MAX_BODY_BYTES = 12 * 1024;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJsonLimited(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("Content-Length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw new Error("BODY_TOO_LARGE");
  }
  if (!request.body) throw new Error("INVALID_JSON");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("INVALID_JSON");
  }
}

function timezoneParts(date: Date, timeZone: string): Record<string, string> {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
}

function localMidnightToUtc(year: number, month: number, day: number): Date {
  const approximateUtc = new Date(Date.UTC(year, month - 1, day));
  const local = timezoneParts(approximateUtc, BRASILIA_TIME_ZONE);
  const representedAsUtc = Date.UTC(
    Number(local.year),
    Number(local.month) - 1,
    Number(local.day),
    Number(local.hour),
    Number(local.minute),
    Number(local.second)
  );
  const offset = representedAsUtc - approximateUtc.getTime();
  return new Date(approximateUtc.getTime() - offset);
}

export function getBrasiliaDayBounds(now = new Date()): { start: string; end: string } {
  const localNow = timezoneParts(now, BRASILIA_TIME_ZONE);
  const year = Number(localNow.year);
  const month = Number(localNow.month);
  const day = Number(localNow.day);
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  return {
    start: localMidnightToUtc(year, month, day).toISOString(),
    end: localMidnightToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate()).toISOString(),
  };
}

function formatBrasiliaTime(date: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BRASILIA_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(date));
}

function getTokenUsage(value: unknown): { prompt: number; completion: number; total: number } | null {
  if (!isObject(value) || !isObject(value.usage)) return null;
  const usage = value.usage;
  const prompt = usage.prompt_tokens;
  const completion = usage.completion_tokens;
  const total = usage.total_tokens;
  if (
    typeof prompt !== "number" || !Number.isSafeInteger(prompt) || prompt < 0 ||
    typeof completion !== "number" || !Number.isSafeInteger(completion) || completion < 0 ||
    typeof total !== "number" || !Number.isSafeInteger(total) || total < 0
  ) return null;
  return { prompt, completion, total };
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }

  let uid: string | null;
  try {
    uid = await verifyFirebaseIdToken(request);
  } catch {
    return jsonResponse({ error: "Não foi possível validar sua sessão Firebase agora. Tente novamente." }, 503);
  }
  if (!uid) return jsonResponse({ error: "Entre na sua conta para usar o Salão do Júri." }, 401);

  if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "Envie os dados no formato JSON." }, 415);
  }

  let body: unknown;
  try {
    body = await readJsonLimited(request);
  } catch (error) {
    return jsonResponse({
      error: error instanceof Error && error.message === "BODY_TOO_LARGE"
        ? "A solicitação excede o limite permitido."
        : "O corpo da requisição não contém um JSON válido.",
    }, error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400);
  }
  if (!isObject(body)) return jsonResponse({ error: "Dados da requisição inválidos." }, 400);

  const rawDescription = typeof body.descricao === "string" ? body.descricao.trim() : "";
  const descriptionCharacters = Array.from(rawDescription);
  if (!rawDescription || descriptionCharacters.length > 1000) {
    return jsonResponse({ error: "A descrição é obrigatória e deve ter no máximo 1.000 caracteres." }, 400);
  }
  if (!isValidProjectInput(rawDescription)) {
    return jsonResponse({ error: INVALID_PROJECT_INPUT_MESSAGE }, 400);
  }
  const tipo = body.tipo === undefined ? null : body.tipo;
  if (tipo !== null && (typeof tipo !== "string" || !PROJECT_TYPES.has(tipo))) {
    return jsonResponse({ error: "O tipo do projeto informado não é válido." }, 400);
  }

  let personalGroqKey: string | null;
  try {
    personalGroqKey = await getUserGroqApiKey(uid, env);
  } catch {
    return jsonResponse({ error: "Não foi possível consultar sua chave Groq pessoal agora." }, 503);
  }
  const usingPersonalKey = Boolean(personalGroqKey);
  const apiKey = personalGroqKey || env.GROQ_API_KEY?.trim();
  if (!apiKey) return jsonResponse({ error: "A chave Groq do servidor não está configurada." }, 503);

  const database = env.FORGE_USAGE_DB;
  if (!usingPersonalKey && !database) {
    return jsonResponse({ error: "O armazenamento de uso do Salão do Júri não está configurado." }, 503);
  }

  let resetAt: string | null = null;
  if (!usingPersonalKey && database) {
    const day = getBrasiliaDayBounds();
    resetAt = day.end;
    try {
      const row = await database.prepare(
        "SELECT COUNT(*) AS used FROM usage_log WHERE uid = ? AND ferramenta = ? AND data >= ? AND data < ?"
      ).bind(uid, "council", day.start, day.end).first<{ used: number }>();
      const used = Number(row?.used);
      if (!Number.isSafeInteger(used) || used < 0) throw new Error("INVALID_USAGE_COUNT");
      if (used >= 1) {
        return jsonResponse({
          error: DAILY_LIMIT_MESSAGE,
          resetAt,
          resetAtBrasilia: formatBrasiliaTime(resetAt),
        }, 429);
      }
    } catch {
      return jsonResponse({ error: "Não foi possível consultar o limite diário do Salão do Júri." }, 503);
    }
  }

  const description = descriptionCharacters.slice(0, 1000).join("");
  const userMessage = (tipo ? `Tipo informado: ${tipo}\n\n` : "") + description;
  let groqResponse: Response;
  try {
    groqResponse = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        temperature: 0.5,
        messages: [
          { role: "system", content: PROMPT_JURI },
          { role: "user", content: userMessage },
        ],
      }),
    });
  } catch {
    return jsonResponse({ error: "Não foi possível conectar ao Salão do Júri agora." }, 502);
  }

  if (groqResponse.status === 429) {
    return jsonResponse({ error: "Salão do Júri ocupado, tente em instantes" }, 503);
  }
  if (!groqResponse.ok) {
    return jsonResponse({ error: "O provedor do Salão do Júri recusou a solicitação." }, 502);
  }

  let result: unknown;
  try {
    result = await groqResponse.json();
  } catch {
    return jsonResponse({ error: "O provedor do Salão do Júri retornou uma resposta inválida." }, 502);
  }
  const choices = isObject(result) && Array.isArray(result.choices) ? result.choices : [];
  const firstChoice = choices[0];
  const message = isObject(firstChoice) && isObject(firstChoice.message) ? firstChoice.message : null;
  const resposta = typeof message?.content === "string" ? message.content.trim() : "";
  if (!resposta) return jsonResponse({ error: "O Salão do Júri não retornou uma resposta utilizável." }, 502);

  if (!usingPersonalKey && database) {
    const usage = getTokenUsage(result);
    if (!usage) return jsonResponse({ error: "A resposta do Salão do Júri veio sem dados de consumo válidos." }, 502);
    try {
      const insert = await database.prepare(
        "INSERT INTO usage_log (uid, ferramenta, data, prompt_tokens, completion_tokens, total_tokens) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(uid, "council", new Date().toISOString(), usage.prompt, usage.completion, usage.total).run();
      if (insert.success === false) throw new Error("USAGE_LOG_INSERT_FAILED");
    } catch {
      return jsonResponse({ error: "A resposta foi gerada, mas não foi possível registrar o uso do Salão do Júri." }, 503);
    }
  }

  return jsonResponse({ resposta });
}
