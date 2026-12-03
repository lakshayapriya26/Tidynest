-- The folder(s) the user chose to scan
CREATE TABLE IF NOT EXISTS watched_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,
  last_scanned_at TEXT
);

-- Fixed list of categories
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

-- Extension -> category rules
CREATE TABLE IF NOT EXISTS extension_rules (
  extension TEXT PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id)
);

-- One row per file found on disk
CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id INTEGER NOT NULL REFERENCES watched_folders(id),
  path TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  extension TEXT,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  size_bytes INTEGER NOT NULL,
  created_at TEXT,
  modified_at TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  is_missing INTEGER NOT NULL DEFAULT 0,
  scanned_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_category ON files(category_id);
CREATE INDEX IF NOT EXISTS idx_files_size ON files(size_bytes);
CREATE INDEX IF NOT EXISTS idx_files_modified ON files(modified_at);

-- Only exists when real metadata was captured. No row = Unknown.
CREATE TABLE IF NOT EXISTS file_sources (
  file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
  website TEXT,
  browser TEXT,
  page_url TEXT,
  referrer_url TEXT,
  download_url TEXT,
  captured_at TEXT NOT NULL
);

-- One row per "Apply" the user confirms
CREATE TABLE IF NOT EXISTS operations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,
  undone_at TEXT
);

-- Each individual move inside an operation
CREATE TABLE IF NOT EXISTS operation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id INTEGER NOT NULL REFERENCES operations(id),
  file_id INTEGER REFERENCES files(id),
  from_path TEXT NOT NULL,
  to_path TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT
);

-- Simple app settings (theme, chosen folder, ...)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
