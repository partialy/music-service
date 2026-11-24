import express from 'express';
import { ApiError } from '../../api/types';
import { kgActions } from './kg-actions';
import { KgClient } from './kg-client';
import { rawSuccess } from './engine-client';
import type { CredentialStore } from '../platform-credentials/store';

export function kgRouter(client: KgClient, managed?: CredentialStore) {
  const router = express.Router();
  for (const action of kgActions) {
    if (managed && !action.proxy) continue;
    router.get(action.path, async (req,res) => {
      res.locals.routeName = action.path;
      res.locals.platform = 'kg';
      res.set('Cache-Control','no-store');
      const params = new URLSearchParams();
      for (const [key,value] of Object.entries(req.query)) {
        if (!(action.params as readonly string[]).includes(key) || typeof value !== 'string' || value.length > 4096 || /[\r\n]/.test(value)) {
          throw new ApiError(400,'input','Invalid KG query parameter');
        }
        if (['page','pagesize','count','hotsize'].includes(key) && (!/^\d+$/.test(value) || Number(value)<1 || Number(value)>(key==='page'?10000:200))) {
          throw new ApiError(400,'input','Invalid KG pagination');
        }
        params.set(key,value);
      }
      if (action.path === '/search' && !(params.get('keywords') || params.get('keyword'))?.trim()) throw new ApiError(400,'input','keywords required');
      const credential = managed ? managed.readRaw('kg',client.variant,true) : req.get('X-Music-Credential') ?? '';
      if (credential.length > 16384 || /[\r\n]/.test(credential)) throw new ApiError(400,'input','Invalid KG credential');
      if (action.credential && !credential) throw new ApiError(400,'input','Own KG credential required');
      rawSuccess(res,await client.call(action.path,params,credential));
    });
  }
  return router;
}
