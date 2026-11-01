export const AI_USAGE_LIMIT = 7;
export const AI_USAGE_WINDOW_SECONDS = 24 * 60 * 60;

export type AiUsageTool = "ui-builder" | "error-explainer";

interface UsageRow {
  used: number;
  window_started_at: number;
}

interface D1StatementLike {
  bind(...values: Array<string | number | null>): D1StatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1StatementLike;
}

export interface UsageSnapshot {
  limit: number;
  used: number;
  remaining: number;
  resetAt: string | null;
}

export interface UsageResult {
  allowed: boolean;
  usage: UsageSnapshot;
}

export async function createUsageUserKey(
  request: Request,
  clientId: unknown
): Promise<string | null> {
  if (
    typeof clientId !== "string" ||
    !/^[A-Za-z0-9_-]{16,80}$/.test(clientId)
  ) {
    return null;
  }

  const ipAddress = request.headers.get("CF-Connecting-IP") || "local";
  const source = new TextEncoder().encode(clientId + "|" + ipAddress);
  const digest = await crypto.subtle.digest("SHA-256", source);

  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function makeSnapshot(row: UsageRow | null, now: number): UsageSnapshot {
  if (!row || now - row.window_started_at >= AI_USAGE_WINDOW_SECONDS) {
    return {
      limit: AI_USAGE_LIMIT,
      used: 0,
      remaining: AI_USAGE_LIMIT,
      resetAt: null,
    };
  }

  const used = Math.min(AI_USAGE_LIMIT, Math.max(0, Number(row.used) || 0));
  const resetAt = new Date(
    (row.window_started_at + AI_USAGE_WINDOW_SECONDS) * 1000
  ).toISOString();

  return {
    limit: AI_USAGE_LIMIT,
    used,
    remaining: Math.max(0, AI_USAGE_LIMIT - used),
    resetAt,
  };
}

export async function readUsage(
  database: D1DatabaseLike,
  userKey: string,
  tool: AiUsageTool
): Promise<UsageSnapshot> {
  const row = await database
    .prepare(
      "SELECT used, window_started_at FROM ai_usage WHERE user_key = ? AND tool = ?"
    )
    .bind(userKey, tool)
    .first<UsageRow>();

  return makeSnapshot(row, Math.floor(Date.now() / 1000));
}

export async function consumeUsage(
  database: D1DatabaseLike,
  userKey: string,
  tool: AiUsageTool
): Promise<UsageResult> {
  const now = Math.floor(Date.now() / 1000);
  const sql = [
    "INSERT INTO ai_usage (user_key, tool, used, window_started_at) VALUES (?, ?, 1, ?)",
    "ON CONFLICT(user_key, tool) DO UPDATE SET",
    "used = CASE WHEN (? - ai_usage.window_started_at) >= ? THEN 1 ELSE ai_usage.used + 1 END,",
    "window_started_at = CASE WHEN (? - ai_usage.window_started_at) >= ? THEN ? ELSE ai_usage.window_started_at END",
    "WHERE (? - ai_usage.window_started_at) >= ? OR ai_usage.used < ?",
    "RETURNING used, window_started_at",
  ].join(" ");

  const row = await database
    .prepare(sql)
    .bind(
      userKey,
      tool,
      now,
      now,
      AI_USAGE_WINDOW_SECONDS,
      now,
      AI_USAGE_WINDOW_SECONDS,
      now,
      now,
      AI_USAGE_WINDOW_SECONDS,
      AI_USAGE_LIMIT
    )
    .first<UsageRow>();

  if (row) {
    return {
      allowed: true,
      usage: makeSnapshot(row, now),
    };
  }

  const usage = await readUsage(database, userKey, tool);
  return { allowed: false, usage };
}
