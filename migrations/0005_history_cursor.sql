CREATE INDEX IF NOT EXISTS idx_price_history_cursor
  ON price_submissions (captured_at DESC, id DESC) WHERE accepted = 1;
