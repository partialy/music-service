// Start the original upstream HTTP server; only disable unsafe shared caching and request-body logging.
const path = require('node:path');
const root = process.env.KG_UPSTREAM_DIR || path.join(__dirname, 'upstream');
process.env.NODE_ENV = 'production';
process.env.platform ??= '';
require(path.join(root, 'util/apicache')).options({ enabled: false });
const original = console.log.bind(console);
console.log = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('server running @')) original(args[0]);
};
console.error = () => original('KG service error');
require(path.join(root, 'server')).startService().catch(() => { original('KG startup failed'); process.exitCode = 1; });
