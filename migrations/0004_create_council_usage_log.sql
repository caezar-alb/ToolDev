-- Create the daily usage log required by the Salão do Júri.
-- Apply this migration to the same D1 database bound as FORGE_USAGE_DB.

CREATE TABLE IF NOT EXISTS usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uid TEXT NOT NULL,
  ferramenta TEXT NOT NULL,
  data TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL CHECK (prompt_tokens >= 0),
  completion_tokens INTEGER NOT NULL CHECK (completion_tokens >= 0),
  total_tokens INTEGER NOT NULL CHECK (total_tokens >= 0)
);

CREATE INDEX IF NOT EXISTS idx_usage_log_uid_tool_date
  ON usage_log (uid, ferramenta, data);
