// Start the original upstream HTTP server; disable unsafe shared caching and keep sanitized error diagnostics.
const path = require('node:path');
const root = process.env.KG_UPSTREAM_DIR || path.join(__dirname, 'upstream');
process.env.NODE_ENV = 'production';
process.env.platform ??= '';
require(path.join(root, 'util/apicache')).options({ enabled: false });

const redact = (text) =>
  String(text ?? '')
    .replace(/(cookie|token|authorization|userid_token|user_token|password)[\s:=]+[^\s;,&"']+/gi, '$1=[REDACTED]')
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

const original = console.log.bind(console);
console.log = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('server running @')) original(args[0]);
};
console.error = (...args) => original('[KG error]', summarizeError(args));
require(path.join(root, 'server')).startService().catch((err) => {
  original('[KG startup failed]', summarizeError([err]));
  process.exitCode = 1;
});
