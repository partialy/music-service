import express, { type Router } from 'express';
import { respond } from '../../api/types';
import { isPlatform } from './platforms';

export function musicRouter(): Router {
  const router = express.Router();
  router.use((req, res) => {
    res.locals.routeName = req.path;
    if (isPlatform(req.query.platform)) res.locals.platform = req.query.platform;
    respond(res, 503, 'server', 'Music engine is not connected', null);
  });
  return router;
}