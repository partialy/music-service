import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { RequestHandler } from 'express';
import type { Outcome } from '../../api/types';

const DAY = 86400000;

export function requestLogger(db: Database.Database): RequestHandler {
  const insert = db.prepare('INSERT INTO request_logs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  return (req, res, next) => {
    const start = performance.now();
    const created = Date.now();
    const id = randomUUID();
    const prefix = req.path.split('/').filter(Boolean);
    const managed = prefix[0] === 'proxy';
    const module = prefix[managed ? 1 : 0] ?? 'unknown';
    if (!['kg', 'lib'].includes(module)) return next();
    res.set('X-Request-Id', id);
    function save(cancelled: boolean) {
      res.off('finish', finished);
      res.off('close', closed);
      const outcome: Outcome = cancelled ? 'cancelled' : res.locals.outcome ?? 'server';
      const platform = res.locals.platform ?? (module === 'kg' ? 'kg' : null);
      try {
        insert.run(id, created, res.locals.routeName ?? '(unmatched)', req.method, module,
          platform, managed ? 'proxy' : 'direct', cancelled ? 499 : res.statusCode,
          outcome, Math.round(performance.now() - start));
      } catch (error) {
        console.error('Unable to persist request log', error instanceof Error ? error.name : 'Unknown error');
      }
    }
    const finished = () => save(false);
    const closed = () => save(!res.writableFinished);
    res.once('finish', finished);
    res.once('close', closed);
    next();
  };
}

export function pruneOperations(db: Database.Database, now = Date.now()) {
  db.prepare('DELETE FROM request_logs WHERE created_at < ?').run(now - 14 * DAY);
  db.prepare('DELETE FROM credential_changes WHERE created_at < ?').run(now - 90 * DAY);
}
