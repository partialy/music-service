import 'dotenv/config';
import path from 'node:path';
import { createApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './db/database';
import { pruneOperations } from './modules/observability/log';

const config = loadConfig();
const db = openDatabase(path.join(config.DATA_DIR, 'music-service.db'));
const prune = () => {
  try { pruneOperations(db); } catch { console.error('Unable to prune old records'); }
};
prune();
const pruneTimer = setInterval(prune, 3600000).unref();
const server = createApp(config, db).listen(config.PORT, config.HOST, () => {
  console.info('music-service listening on %s:%d', config.HOST, config.PORT);
});
function shutdown() {
  clearInterval(pruneTimer);
  server.close(() => db.close());
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
