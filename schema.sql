-- BurnSub D1 Schema
-- Run via: npx wrangler d1 execute burnsub-db --file=schema.sql

CREATE TABLE IF NOT EXISTS permalinks (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  created_at INTEGER DEFAULT (unixepoch()),
  hits INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS showcase (
  id TEXT PRIMARY KEY,
  style_id TEXT,
  clip_url TEXT,
  creator TEXT,
  caption_sample TEXT,
  created_at INTEGER DEFAULT (unixepoch()),
  approved INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stats (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  font TEXT,
  color TEXT,
  animation TEXT,
  country TEXT,
  duration_seconds INTEGER,
  encode_path TEXT,
  preset TEXT,
  created_at INTEGER DEFAULT (unixepoch())
);
-- Existing deployments: the two columns above were added later.
--   ALTER TABLE stats ADD COLUMN encode_path TEXT;
--   ALTER TABLE stats ADD COLUMN preset TEXT;

-- Funnel telemetry. Deliberately separate from `stats` so the public burn counter
-- (which counts rows in `stats`) can never be inflated by funnel traffic.
-- session_id is a per-tab random value from sessionStorage, not a persistent identifier.
CREATE TABLE IF NOT EXISTS events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  step TEXT NOT NULL,
  session_id TEXT,
  device TEXT,
  referrer_host TEXT,
  country TEXT,
  meta TEXT,
  created_at INTEGER DEFAULT (unixepoch())
);

-- Fixed-window counters for the write guards. `id` is bucket:iphash:window.
CREATE TABLE IF NOT EXISTS rate_limits (
  id TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at);
CREATE INDEX IF NOT EXISTS idx_events_step ON events(step);
CREATE INDEX IF NOT EXISTS idx_rate_limits_created ON rate_limits(created_at);
CREATE INDEX IF NOT EXISTS idx_permalinks_created ON permalinks(created_at);
CREATE INDEX IF NOT EXISTS idx_showcase_created ON showcase(created_at);
CREATE INDEX IF NOT EXISTS idx_stats_created ON stats(created_at);
CREATE INDEX IF NOT EXISTS idx_showcase_approved ON showcase(approved);
