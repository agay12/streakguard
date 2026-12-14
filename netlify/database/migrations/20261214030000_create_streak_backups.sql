-- StreakGuard cloud backups (Netlify Database).
-- One row per recovery code. Only the SHA-256 hash of the code is stored,
-- never the code itself. data holds the user's sites array as JSON.
CREATE TABLE IF NOT EXISTS streak_backups (
  code_hash  TEXT PRIMARY KEY,
  data       JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
