-- D1 schema for maple-patch-core focus tracking (/api/focus)
CREATE TABLE IF NOT EXISTS item_focus (
  patch_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  total_focus_sec INTEGER NOT NULL DEFAULT 0,
  focus_views INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (patch_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_item_focus_patch_id
  ON item_focus (patch_id);
