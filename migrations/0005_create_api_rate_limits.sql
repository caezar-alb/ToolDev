-- Atomic server-side rate-limit buckets for AI and sensitive provider-management endpoints.
-- Subjects are SHA-256 hashes; raw Firebase UIDs and client IP addresses are not stored.
CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('user', 'ip', 'global', 'product')),
  route TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  window_started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_window
  ON api_rate_limits (window_started_at);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_scope_route
  ON api_rate_limits (scope, route);
