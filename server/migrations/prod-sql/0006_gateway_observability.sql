-- 统一网关请求日志表与小时预聚合指标表（兼容已有数据库平滑升级）
CREATE TABLE IF NOT EXISTS gateway_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  req_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  service TEXT NOT NULL,
  platform TEXT,
  mode TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  query_summary TEXT,
  status INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  cache_status TEXT NOT NULL DEFAULT 'BYPASS',
  duration_ms INTEGER NOT NULL,
  upstream_ms INTEGER,
  client_ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_gateway_logs_created ON gateway_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_logs_service_created ON gateway_logs(service, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_logs_outcome_created ON gateway_logs(outcome, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_logs_path_created ON gateway_logs(path, created_at DESC);

CREATE TABLE IF NOT EXISTS gateway_metrics_hourly (
  hour INTEGER NOT NULL,
  service TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  succeeded INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  input_errors INTEGER NOT NULL DEFAULT 0,
  cancelled INTEGER NOT NULL DEFAULT 0,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  cache_misses INTEGER NOT NULL DEFAULT 0,
  duration_sum_ms INTEGER NOT NULL DEFAULT 0,
  b_100 INTEGER NOT NULL DEFAULT 0,
  b_300 INTEGER NOT NULL DEFAULT 0,
  b_1000 INTEGER NOT NULL DEFAULT 0,
  b_3000 INTEGER NOT NULL DEFAULT 0,
  b_over INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, service, platform, mode)
);
CREATE INDEX IF NOT EXISTS idx_gateway_metrics_hour ON gateway_metrics_hourly(hour);
