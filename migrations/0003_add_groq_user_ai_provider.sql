BEGIN TRANSACTION;

ALTER TABLE user_ai_keys RENAME TO user_ai_keys_old;

CREATE TABLE user_ai_keys (
  user_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'grok', 'groq', 'gemini', 'claude')),
  model TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO user_ai_keys (user_id, provider, model, encrypted_key, iv, updated_at)
SELECT user_id, provider, model, encrypted_key, iv, updated_at
FROM user_ai_keys_old;

DROP TABLE user_ai_keys_old;

COMMIT;
