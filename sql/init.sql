CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  original_name TEXT,
  mime TEXT,
  size INTEGER,
  title TEXT,
  description TEXT,
  video_url TEXT,
  start_sec REAL DEFAULT 0,
  end_sec REAL,
  clip_duration REAL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
