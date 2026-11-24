CREATE TABLE IF NOT EXISTS credentials (
  platform TEXT NOT NULL, adapter TEXT NOT NULL, sealed TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0,1)), updated_at INTEGER NOT NULL,
  PRIMARY KEY (platform, adapter)
);
CREATE TABLE IF NOT EXISTS credential_changes (
  id INTEGER PRIMARY KEY, platform TEXT NOT NULL, adapter TEXT NOT NULL,
  action TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS credential_changes_created ON credential_changes(created_at);
CREATE TABLE IF NOT EXISTS request_logs (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, route TEXT NOT NULL,
  method TEXT NOT NULL, module TEXT NOT NULL, platform TEXT, mode TEXT NOT NULL,
  status INTEGER NOT NULL, outcome TEXT NOT NULL, duration_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS request_logs_created ON request_logs(created_at);
CREATE INDEX IF NOT EXISTS request_logs_route_created ON request_logs(route, created_at);
