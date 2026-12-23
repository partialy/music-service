CREATE TABLE IF NOT EXISTS gateway_error_details (
  log_id INTEGER PRIMARY KEY REFERENCES gateway_logs(id) ON DELETE CASCADE,
  detail TEXT NOT NULL
);
