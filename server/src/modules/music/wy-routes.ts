import express from 'express';
import { ApiError } from '../../api/types';
import { wyActions } from './wy-actions';
import { WyClient } from './wy-client';
import { rawSuccess } from './engine-client';
import type { CredentialStore } from '../platform-credentials/store';

export function wyRouter(client: WyClient, managed?: CredentialStore) {
  const router = express.Router();
  for (const action of wyActions) {
    if (managed && !action.proxy) continue;
    router.get(action.path, async (req,res) => {
      res.locals.routeName = action.path;
      res.locals.platform = 'wy';
      res.set('Cache-Control','no-store');
      const params = new URLSearchParams();
      for (const [key,value] of Object.entries(req.query)) {
        if (!(action.params as readonly string[]).includes(key) || typeof value !== 'string' || value.length > 4096 || /[\r\n]/.test(value)) {
          throw new ApiError(400,'input','Invalid WY query parameter');
        }
        if (['limit','offset'].includes(key) && (!/^\d+$/.test(value) || Number(value)<(key==='offset'?0:1) || Number(value)>(key==='offset'?100000:200))) {
          throw new ApiError(400,'input','Invalid WY pagination');
        }
        params.set(key,value);
      }
      if (['/search','/cloudsearch','/search/suggest'].includes(action.path) && !(params.get('keywords') || params.get('keyword'))?.trim()) throw new ApiError(400,'input','keywords required');
      if (action.path === '/playlist/track/all' && !params.has('limit')) params.set('limit','100');
      const credential = managed ? managed.readRaw('wy','wy',true) : req.get('X-Music-Credential') ?? '';
      if (credential.length > 16384 || /[\r\n]/.test(credential)) throw new ApiError(400,'input','Invalid WY credential');
      if (action.credential && !credential) throw new ApiError(400,'input','Own WY credential required');
      rawSuccess(res,await client.call(action.path,params,credential));
    });
  }
  return router;
}
