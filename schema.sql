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
  created_at INTEGER DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_permalinks_created ON permalinks(created_at);
CREATE INDEX IF NOT EXISTS idx_showcase_created ON showcase(created_at);
CREATE INDEX IF NOT EXISTS idx_stats_created ON stats(created_at);
CREATE INDEX IF NOT EXISTS idx_showcase_approved ON showcase(approved);
