const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const privateTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-wy-'));
process.env.TMPDIR = privateTmp;
process.env.TEMP = privateTmp;
process.env.TMP = privateTmp;
const root = path.dirname(require.resolve('NeteaseCloudMusicApi/package.json'));
require(path.join(root, 'util/apicache')).options({ enabled: false });

const redact = (text) =>
  String(text ?? '')
    .replace(/(cookie|token|authorization|MUSIC_U|MUSIC_A|MUSIC_R|__csrf|password)[\s:=]+[^\s;,&"']+/gi, '$1=[REDACTED]')
    .slice(0, 300);

const summarizeError = (args) => {
  const parts = args.slice(0, 3).map((arg) => {
    if (arg instanceof Error) return `${arg.name}: ${redact(arg.message)}`;
    if (arg && typeof arg === 'object') {
      const code = arg.code || arg.status || arg.statusCode || '';
      const msg = arg.message || arg.msg || '';
      return [code, msg].filter(Boolean).map(redact).join(' ') || '[Object]';
    }
    return redact(arg);
  }).filter(Boolean);
  return parts.join(' | ') || 'unknown';
};

// Outbound proxies are infrastructure configuration, not a caller-controlled network tunnel.
const optionPath = require.resolve(path.join(root, 'util/option.js'));
const originalOption = require(optionPath);
require.cache[optionPath].exports = (...args) => {
  const options = originalOption(...args);
  delete options.proxy;
  return options;
};
const log = console.log.bind(console);
const logger = require(path.join(root, 'util/logger.js'));
for (const key of ['debug', 'info', 'warn', 'success']) {
  logger[key] = () => {};
}
for (const key of ['error', 'critical']) {
  logger[key] = (...args) => log('[WY upstream error]', summarizeError(args));
}
console.log = () => {};
console.info = () => {};
console.error = (...args) => log('[WY upstream error]', summarizeError(args));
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
    Promise.resolve().then(() => require(path.join(root, 'generateConfig'))()).catch((err) => log('[WY anonymous init failed]', summarizeError([err])));
  }
}).catch((err) => { log('[WY startup failed]', summarizeError([err])); process.exitCode = 1; });
