CREATE TABLE IF NOT EXISTS crop_catalog_versions (
  version TEXT PRIMARY KEY,
  catalog_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crop_catalog_images (
  version TEXT NOT NULL REFERENCES crop_catalog_versions(version),
  crop_id TEXT NOT NULL,
  base64_png TEXT NOT NULL,
  PRIMARY KEY (version, crop_id)
);

CREATE TABLE IF NOT EXISTS crop_sync_current (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  job_id TEXT NOT NULL,
  version TEXT NOT NULL REFERENCES crop_catalog_versions(version),
  completed_at INTEGER NOT NULL,
  summary_json TEXT NOT NULL,
  price_snapshot_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crop_catalog_seed_ids (
  id TEXT PRIMARY KEY
);

ALTER TABLE default_prices ADD COLUMN source_updated_at INTEGER;
