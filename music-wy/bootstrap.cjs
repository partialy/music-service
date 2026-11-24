const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const privateTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-wy-'));
process.env.TMPDIR = privateTmp;
process.env.TEMP = privateTmp;
process.env.TMP = privateTmp;
const root = path.dirname(require.resolve('NeteaseCloudMusicApi/package.json'));
require(path.join(root, 'util/apicache')).options({ enabled: false });
// Outbound proxies are infrastructure configuration, not a caller-controlled network tunnel.
const optionPath = require.resolve(path.join(root, 'util/option.js'));
const originalOption = require(optionPath);
require.cache[optionPath].exports = (...args) => {
  const options = originalOption(...args);
  delete options.proxy;
  return options;
};
const logger = require(path.join(root, 'util/logger.js'));
for (const key of ['debug', 'info', 'warn', 'error', 'success', 'critical']) {
  logger[key] = () => {};
}
const log = console.log.bind(console);
console.log = () => {};
console.info = () => {};
console.error = () => log('WY upstream error');
const token = path.join(os.tmpdir(), 'anonymous_token');
if (!fs.existsSync(token)) fs.writeFileSync(token, '', { encoding: 'utf8', mode: 0o600 });
process.once('exit', () => { try { fs.unlinkSync(token); fs.rmdirSync(privateTmp); } catch {} });
// Start the original server without an npm version lookup or mandatory network startup.
require(path.join(root, 'server')).serveNcmApi({
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || '3203'),
  checkVersion: false,
}).then(app => {
  app.server.once('listening', () => log('WY listening'));
  // Native anonymous registration is optional and must not block HTTP startup.
  if (process.env.WY_ANONYMOUS_INIT === 'true') {
    Promise.resolve().then(() => require(path.join(root, 'generateConfig'))()).catch(() => log('WY anonymous initialization failed'));
  }
}).catch(() => { log('WY startup failed'); process.exitCode = 1; });