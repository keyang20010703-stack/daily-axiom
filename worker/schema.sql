-- THE DAILY AXIOM Cloudflare D1 Schema (Strongly Consistent SQLite)

CREATE TABLE IF NOT EXISTS kv_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS puzzle_configs (
  key TEXT PRIMARY KEY,
  seed_offset INTEGER NOT NULL DEFAULT 0,
  custom_override_json TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  year_level INTEGER NOT NULL,
  class_name TEXT NOT NULL,
  total_score INTEGER NOT NULL DEFAULT 0,
  solved_count INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_played_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  year_level INTEGER NOT NULL,
  puzzle_type TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  time_sec INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  won INTEGER NOT NULL,
  is_archive INTEGER NOT NULL DEFAULT 0,
  details_json TEXT NOT NULL DEFAULT '{}',
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_submissions_date_year ON submissions (date, year_level, puzzle_type);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions (student_id);

CREATE TABLE IF NOT EXISTS krillion_counts (
  bucket_key TEXT NOT NULL,
  answer TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, answer)
);
