-- Apply once before enabling crawl sources. Existing RSS does not need this table.
CREATE TABLE IF NOT EXISTS ingestion_discovery_state (
  source_id TEXT PRIMARY KEY,
  last_started_at TIMESTAMPTZ NOT NULL,
  next_allowed_at TIMESTAMPTZ NOT NULL
);
