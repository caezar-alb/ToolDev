export const AI_USAGE_LIMIT = 7;
export const PROOFLOOP_USAGE_LIMIT = 1;
export const BACKGROUND_REMOVAL_USAGE_LIMIT = 15;
export const ASSET_ORGANIZER_USAGE_LIMIT = 7;
export const AI_USAGE_WINDOW_SECONDS = 24 * 60 * 60;

export type AiUsageTool = "ui-builder" | "error-explainer" | "background-removal" | "asset-organizer" | "text-humanizer" | "proofloop";

interface UsageRow { used: number; window_started_at: number; }
interface D1StatementLike {
  bind(...values: Array<string | number | null>): D1StatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run?(): Promise<unknown>;
}
export interface D1DatabaseLike { prepare(query: string): D1StatementLike; }
export interface UsageSnapshot { limit: number; used: number; remaining: number; resetAt: string | null; }
export interface UsageResult { allowed: boolean; usage: UsageSnapshot; }

const USAGE_DEVICE_COOKIE = "forge_device";
function getToolLimit(tool: AiUsageTool): number {
  if (tool === "background-removal") return BACKGROUND_REMOVAL_USAGE_LIMIT;
  if (tool === "asset-organizer") return ASSET_ORGANIZER_USAGE_LIMIT;
  if (tool === "proofloop") return PROOFLOOP_USAGE_LIMIT;
  return AI_USAGE_LIMIT;
}
export function readUsageDeviceId(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)forge_device=([A-Za-z0-9_-]{16,80})(?:;|$)/);
  return match ? match[1] : null;
}
export function createUsageDeviceId(): string { return crypto.randomUUID().replace(/-/g, ""); }
export function usageDeviceCookie(deviceId: string): string {
  return USAGE_DEVICE_COOKIE + "=" + deviceId + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax";
}
export async function createUsageUserKeyFromDeviceId(deviceId: string): Promise<string> {
  const source = new TextEncoder().encode(deviceId);
  const digest = await crypto.subtle.digest("SHA-256", source);
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}
export async function createUsageUserKey(request: Request): Promise<string | null> {
  const deviceId = readUsageDeviceId(request);
  return deviceId ? createUsageUserKeyFromDeviceId(deviceId) : null;
}
function makeSnapshot(row: UsageRow | null, now: number, tool: AiUsageTool): UsageSnapshot {
  const limit = getToolLimit(tool);
  if (!row || now - row.window_started_at >= AI_USAGE_WINDOW_SECONDS) return {limit,used:0,remaining:limit,resetAt:null};
  const used = Math.min(limit, Math.max(0, Number(row.used) || 0));
  const resetAt = new Date((row.window_started_at + AI_USAGE_WINDOW_SECONDS) * 1000).toISOString();
  return {limit,used,remaining:Math.max(0,limit-used),resetAt};
}
export async function readUsage(database:D1DatabaseLike,userKey:string,tool:AiUsageTool):Promise<UsageSnapshot>{
  const row=await database.prepare("SELECT used, window_started_at FROM ai_usage WHERE user_key = ? AND tool = ?").bind(userKey,tool).first<UsageRow>();
  return makeSnapshot(row,Math.floor(Date.now()/1000),tool);
}
export async function consumeUsage(database:D1DatabaseLike,userKey:string,tool:AiUsageTool):Promise<UsageResult>{
  const now=Math.floor(Date.now()/1000);const limit=getToolLimit(tool);
  const sql=[
    "INSERT INTO ai_usage (user_key, tool, used, window_started_at) VALUES (?, ?, 1, ?)",
    "ON CONFLICT(user_key, tool) DO UPDATE SET",
    "used = CASE WHEN (? - ai_usage.window_started_at) >= ? THEN 1 ELSE ai_usage.used + 1 END,",
    "window_started_at = CASE WHEN (? - ai_usage.window_started_at) >= ? THEN ? ELSE ai_usage.window_started_at END",
    "WHERE (? - ai_usage.window_started_at) >= ? OR ai_usage.used < ?",
    "RETURNING used, window_started_at",
  ].join(" ");
  const row=await database.prepare(sql).bind(userKey,tool,now,now,AI_USAGE_WINDOW_SECONDS,now,AI_USAGE_WINDOW_SECONDS,now,now,AI_USAGE_WINDOW_SECONDS,limit).first<UsageRow>();
  if(row)return {allowed:true,usage:makeSnapshot(row,now,tool)};
  const usage=await readUsage(database,userKey,tool);
  return {allowed:false,usage};
}


export interface QuotaReservation {
  allowed: boolean;
  reservationId: string | null;
  usage: UsageSnapshot;
}

const DAILY_QUOTAS: Partial<Record<AiUsageTool, number>> = {
  "error-explainer": 10,
  "ui-builder": 2,
  "proofloop": 1,
};

function isWeeklyTool(tool: AiUsageTool): boolean {
  return tool === "proofloop";
}

function nextBrasiliaMidnight(now: Date): string {
  const brasilia = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(
    brasilia.getUTCFullYear(),
    brasilia.getUTCMonth(),
    brasilia.getUTCDate() + 1,
    3, 0, 0, 0,
  )).toISOString();
}

function quotaLimit(tool: AiUsageTool): number {
  return DAILY_QUOTAS[tool] ?? getToolLimit(tool);
}

function quotaWindowStart(tool: AiUsageTool, now: Date): string {
  if (isWeeklyTool(tool)) {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  const brasilia = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(
    brasilia.getUTCFullYear(),
    brasilia.getUTCMonth(),
    brasilia.getUTCDate(),
    3, 0, 0, 0,
  )).toISOString();
}

function quotaWindowSql(_tool: AiUsageTool): string {
  return "created_at >= ? AND created_at <= ?";
}

export async function readLoggedUsage(
  database: D1DatabaseLike,
  userId: string,
  tool: AiUsageTool,
  now = new Date(),
): Promise<UsageSnapshot> {
  const windowSql = quotaWindowSql(tool);
  const sql = `SELECT COUNT(*) AS used, MIN(created_at) AS oldest_at FROM usage_log WHERE user_id = ? AND tool = ? AND ${windowSql}`;
  const values = [userId, tool, quotaWindowStart(tool, now), now.toISOString()];
  const row = await database.prepare(sql).bind(...values).first<{ used: number; oldest_at: string | null }>();
  const used = Math.max(0, Number(row?.used) || 0);
  const limit = quotaLimit(tool);
  const resetAt = isWeeklyTool(tool)
    ? (row?.oldest_at ? new Date(new Date(row.oldest_at).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString() : null)
    : nextBrasiliaMidnight(now);
  return { limit, used, remaining: Math.max(0, limit - used), resetAt };
}

/**
 * Atomically reserves one usage_log row before the provider is called.
 * The row itself is the quota reservation, so concurrent requests cannot
 * pass the same remaining slot. Token counters are filled after the response.
 */
export async function reserveLoggedUsage(
  database: D1DatabaseLike,
  userId: string,
  tool: AiUsageTool,
  now = new Date(),
): Promise<QuotaReservation> {
  if (!userId) throw new Error("Usuário não autenticado para reservar a cota.");
  const id = crypto.randomUUID();
  const createdAt = now.toISOString();
  const limit = quotaLimit(tool);
  const windowSql = quotaWindowSql(tool);
  const countValues = [userId, tool, quotaWindowStart(tool, now), createdAt];
  const insertSql = `INSERT INTO usage_log (id, user_id, tool, created_at, prompt_tokens, completion_tokens, total_tokens)
    SELECT ?, ?, ?, ?, 0, 0, 0
    WHERE (SELECT COUNT(*) FROM usage_log WHERE user_id = ? AND tool = ? AND ${windowSql}) < ?
    RETURNING id`;
  const row = await database.prepare(insertSql)
    .bind(id, userId, tool, createdAt, ...countValues, limit)
    .first<{ id: string }>();
  const usage = await readLoggedUsage(database, userId, tool, now);
  return { allowed: Boolean(row?.id), reservationId: row?.id || null, usage };
}

export interface ProviderTokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

/** Persist the exact token counters returned by the Groq-compatible API response. */
export async function recordTokenUsage(
  database: D1DatabaseLike,
  userId: string,
  tool: AiUsageTool,
  usage: ProviderTokenUsage,
  reservationId?: string,
): Promise<void> {
  const values = [usage.prompt_tokens, usage.completion_tokens, usage.total_tokens];
  if (!userId || values.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new Error("Dados de consumo de tokens inválidos.");
  }
  const statement = reservationId
    ? database.prepare("UPDATE usage_log SET prompt_tokens = ?, completion_tokens = ?, total_tokens = ? WHERE id = ? AND user_id = ? AND tool = ?")
        .bind(usage.prompt_tokens, usage.completion_tokens, usage.total_tokens, reservationId, userId, tool)
    : database.prepare(
        "INSERT INTO usage_log (id, user_id, tool, created_at, prompt_tokens, completion_tokens, total_tokens) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), userId, tool, new Date().toISOString(), usage.prompt_tokens, usage.completion_tokens, usage.total_tokens);
  if (!statement.run) throw new Error("O binding D1 não permite registrar o consumo de tokens.");
  await statement.run();
}
