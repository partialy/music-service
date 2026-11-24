import 'dotenv/config';
import path from 'node:path';
import { createApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './db/database';

const config = loadConfig();
const db = openDatabase(path.join(config.DATA_DIR, 'music-service.db'));
const server = createApp(config, db).listen(config.PORT, config.HOST, () => {
  console.info('music-service listening on %s:%d', config.HOST, config.PORT);
});
function shutdown() {
  server.close(() => db.close());
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
