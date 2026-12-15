-- Smart asset organization: per-file classification label and manual override flag.
-- smart_category stores the effective label (e.g. 'Pinterest', 'Screenshots').
-- smart_category_manual = 1 means the user chose it; rescans must not overwrite it.
ALTER TABLE files ADD COLUMN smart_category TEXT;
ALTER TABLE files ADD COLUMN smart_category_manual INTEGER NOT NULL DEFAULT 0;
