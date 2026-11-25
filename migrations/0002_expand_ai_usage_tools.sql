-- Expand the ai_usage tool allowlist to include the current ForgeDev tools.
-- Apply this migration to the same D1 database bound as FORGE_USAGE_DB.
-- Existing usage counters are preserved.

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

CREATE TABLE ai_usage_new (
  user_key TEXT NOT NULL,
  tool TEXT NOT NULL CHECK (
    tool IN (
      'ui-builder',
      'error-explainer',
      'background-removal',
      'asset-organizer',
      'text-humanizer',
      'proofloop'
    )
  ),
  used INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL,
  PRIMARY KEY (user_key, tool)
);

INSERT INTO ai_usage_new (user_key, tool, used, window_started_at)
SELECT user_key, tool, used, window_started_at
FROM ai_usage;

DROP TABLE ai_usage;

ALTER TABLE ai_usage_new RENAME TO ai_usage;

COMMIT;

PRAGMA foreign_keys = ON;
