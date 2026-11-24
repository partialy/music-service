import http from 'node:http';
import https from 'node:https';
import { gunzipSync, inflateSync, brotliDecompressSync } from 'node:zlib';
import express, { type Request, type Response } from 'express';
import type { AppConfig } from '../../config/env';
import { ApiError } from '../../api/types';
import { cookieMap } from './types';
import { kgActions } from './kg-actions';
import { wyActions } from './wy-actions';
import type { CredentialStore } from '../platform-credentials/store';

type Engine = 'kg' | 'kg-lite' | 'wy';
const MAX_REQUEST = 100 * 1024 * 1024;
const hop = new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade']);
const secretKey = /^(cookie|cookies|set-cookie|authorization|token|access_token|refresh_token|client_secret|password|userid_token|user_token|MUSIC_U|MUSIC_A|MUSIC_R|__csrf)$/i;

function excluded(headers: http.IncomingHttpHeaders) {
  return new Set([...hop, ...String(headers.connection ?? '').toLowerCase().split(',').map(s=>s.trim())]);
}
function unsafe(value: unknown, secrets: string[]): boolean {
  if (typeof value === 'string') return secrets.some(s=>s.length >= 8 && value.includes(s));
  if (Array.isArray(value)) return value.some(v=>unsafe(v,secrets));
  if (value && typeof value === 'object') return Object.entries(value).some(([k,v])=>secretKey.test(k)||unsafe(v,secrets));
  return false;
}
export function scopedCookie(cookie: string, prefix: string): string | undefined {
  const [pair, ...attrs] = cookie.split(';');
  if (!pair || !pair.includes('=')) return;
  // Host-only cookies with a root-only browser constraint cannot be isolated by path.
  if (/^\s*__Host-/i.test(pair)) return;
  const original = attrs.find(a=>/^\s*path\s*=/i.test(a))?.split('=').slice(1).join('=').trim() || '/';
  const suffix = original.startsWith('/') && !/[\\\r\n]/.test(original) && !original.split('/').includes('..') ? original : '/';
  return [pair.trim(), ...attrs.filter(a=>!/^\s*(domain|path)\s*=/i.test(a)).map(a=>a.trim()),
    'Path='+prefix+(suffix==='/'?'/':suffix)].join('; ');
}
async function requestBody(req: Request) {
  const length = Number(req.headers['content-length'] || 0);
  if (length > MAX_REQUEST) throw new ApiError(413,'input','Request body too large');
  const parts: Buffer[] = []; let size = 0;
  for await (const value of req) {
    const b = Buffer.isBuffer(value) ? value : Buffer.from(value);
    size += b.length;
    if (size > MAX_REQUEST) throw new ApiError(413,'input','Request body too large');
    parts.push(b);
  }
  return Buffer.concat(parts);
}
function upstreamRequest(url: URL, req: Request, headers: http.OutgoingHttpHeaders, body: Buffer, timeout: number, max: number) {
  return new Promise<{status: number; headers: http.IncomingHttpHeaders; body: Buffer}>((resolve,reject)=>{
    const signal = AbortSignal.timeout(timeout);
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.request(url,{method:req.method,headers,signal}, response=>{
      let size = 0; const parts: Buffer[] = [];
      response.on('data',(chunk: Buffer)=>{
        size += chunk.length;
        if(size>max) { response.destroy(); reject(new ApiError(502,'upstream','Upstream response too large')); }
        else parts.push(chunk);
      });
      response.on('error',err=>reject(signal.aborted?new ApiError(504,'timeout','Music engine request timed out'):err));
      response.on('aborted',()=>reject(signal.aborted?new ApiError(504,'timeout','Music engine request timed out'):new Error('upstream aborted')));
      response.on('end',()=>resolve({status:response.statusCode ?? 502,headers:response.headers,body:Buffer.concat(parts)}));
    });
    request.on('error',err=>reject(signal.aborted?new ApiError(504,'timeout','Music engine request timed out'):err));
    request.end(body.length ? body : undefined);
  });
}
function decoded(body: Buffer, encoding: string, max: number) {
  const options = {maxOutputLength:max};
  if (encoding==='gzip') return gunzipSync(body,options);
  if (encoding==='deflate') return inflateSync(body,options);
  if (encoding==='br') return brotliDecompressSync(body,options);
  if (!encoding || encoding==='identity') return body;
  throw new ApiError(502,'upstream','Unsupported upstream JSON encoding');
}
function setHeaders(res: Response, headers: http.IncomingHttpHeaders, json: boolean, managed: boolean, prefix: string, url: URL, suppressCookies: boolean) {
  const omit = excluded(headers);
  for(const [key,value] of Object.entries(headers)) {
    if (value===undefined || omit.has(key) || key.startsWith('access-control-') || key.startsWith('cross-origin-') ||
      key.startsWith('content-security-policy') || ['content-length','set-cookie','location','server','x-powered-by','cache-control','expires','etag','last-modified','vary','x-frame-options','strict-transport-security','refresh','clear-site-data','www-authenticate','alt-svc','link'].includes(key) ||
      (json && ['content-type','content-encoding','content-range','content-disposition','accept-ranges','content-md5','digest'].includes(key))) continue;
    if (!managed) res.setHeader(key,value);
  }
  if (!managed) {
    const cookies=(headers['set-cookie']??[]).map(c=>scopedCookie(c,prefix)).filter((c):c is string=>Boolean(c));
    if(!suppressCookies && cookies.length) res.setHeader('Set-Cookie',cookies);
    if(headers.location) {
      try {
        const dest=new URL(headers.location,url);
        if (dest.origin===url.origin) res.setHeader('Location',prefix+dest.pathname+dest.search+dest.hash);
        else if (['http:','https:'].includes(dest.protocol)) res.setHeader('Location',dest.href);
      } catch {}
    }
  }
  res.set('Cache-Control','no-store');
}

export function jsProxyRouter(config: AppConfig, engine: Engine, credentials?: CredentialStore) {
  const router=express.Router();
  const base=engine==='wy'?config.musicWyUrl:engine==='kg-lite'?config.musicKgLiteUrl:config.musicKgUrl;
  const timeout=engine==='wy'?config.musicWyTimeoutMs:engine==='kg-lite'?config.musicKgLiteTimeoutMs:config.musicKgTimeoutMs;
  const prefix='/api/v1/'+(credentials?'proxy/':'')+engine;
  const actions=engine==='wy'?wyActions:kgActions;

  // Register gateway-specific overrides here before the generic handler.
  router.use(async(req,res)=>{
    const index=req.url.indexOf('?');
    const rawPath=index<0?req.url:req.url.slice(0,index);
    const query=index<0?'':req.url.slice(index);
    let route:string;
    try { route=decodeURIComponent(rawPath); } catch {throw new ApiError(400,'input','Invalid path');}
    if(!route.startsWith('/')||route.startsWith('//')||/[\\%\x00-\x20\x7f?#]/.test(route)||route.split('/').some(s=>s==='.'||s==='..'))
      throw new ApiError(400,'input','Invalid upstream path');
    res.locals.routeName=route;
    res.locals.platform=engine==='wy'?'wy':'kg';
    // Raw arbitrary upstream request/crypto tools are not normal music API routes.
    if(engine==='wy' && /^\/(?:api|eapi\/decrypt)(?:\/|$)/i.test(route)) throw new ApiError(403,'input','Internal upstream utility is not exposed');
    if(['CONNECT','TRACE'].includes(req.method)) throw new ApiError(405,'input','Unsupported method');
    const target=new URL(base);
    target.pathname=target.pathname.replace(/\/$/,'')+rawPath;
    target.search=query;
    const headers:http.OutgoingHttpHeaders={};
    const skip=excluded(req.headers);
    for(const [key,value] of Object.entries(req.headers)) {
      if(value===undefined||skip.has(key)||['host','content-length','expect','x-music-credential','x-music-admin-token','forwarded'].includes(key)||key.startsWith('x-forwarded-'))continue;
      headers[key]=value;
    }
    const custom=req.get('X-Music-Credential');
    const ownHeader=Boolean(custom?.trim()||req.get('Cookie')?.trim()||req.get('Authorization')?.trim());
    if(custom?.trim()) headers.cookie=custom;
    const params=new URLSearchParams(query);
    const ownQuery=[...params.keys()].some(k=>k==='cookie'||k.startsWith('cookie['));
    const body=await requestBody(req);
    const hasBody=body.length>0;
    let managed=false;
    let managedCookie='';
    if(credentials && !ownHeader && !ownQuery) {
      // Only inject the shared account on known read operations and safe parameters.
      // All other calls stay native anonymous/caller-body-credential requests.
      const action=actions.find(a=>a.path===route && a.proxy);
      if(action && ['GET','HEAD','POST'].includes(req.method)) {
        let bodyKeys: string[] | undefined = hasBody ? undefined : [];
        if(hasBody && !req.get('Content-Encoding')) {
          try {
            const type=(req.get('Content-Type')??'').split(';')[0]?.trim().toLowerCase();
            if(type==='application/json') {
              const data:unknown=JSON.parse(body.toString('utf8'));
              if(data && typeof data==='object' && !Array.isArray(data)) bodyKeys=Object.keys(data);
            } else if(type==='application/x-www-form-urlencoded') bodyKeys=[...new URLSearchParams(body.toString('utf8')).keys()];
          } catch { /* Let native service interpret the body. */ }
        }
        if(bodyKeys && !bodyKeys.some(k=>k==='cookie'||k.startsWith('cookie['))) {
          if([...params.keys(),...bodyKeys].some(k=>!(action.params as readonly string[]).includes(k)))
            throw new ApiError(400,'input','Use your own Cookie for additional parameters');
          managedCookie=credentials.readRaw(engine==='wy'?'wy':'kg',engine,true);
          headers.cookie=managedCookie; managed=true;
        }
      }
    }
    // Do not ask for a compressed representation when JSON needs wrapping.
    headers['accept-encoding']='identity';
    if(hasBody||req.headers['content-length']!==undefined) headers['content-length']=String(body.length);
    let result:Awaited<ReturnType<typeof upstreamRequest>>;
    try { result=await upstreamRequest(target,req,headers,body,timeout,config.musicGoMaxResponseBytes); }
    catch(error) {
      if(error instanceof ApiError)throw error;
      throw new ApiError(503,'server','Music engine is not connected');
    }
    const {status}=result;
    const json=/\b(?:application\/(?:[\w.+-]*\+)?json|text\/json)\b/i.test(String(result.headers['content-type']??''));
    res.locals.outcome=status<400?'success':'upstream';
    if(req.method==='HEAD'||status===204||status===304||status===205) {
      setHeaders(res,result.headers,false,managed,prefix,target,Boolean(credentials));
      return res.status(status).end();
    }
    if(json) {
      let raw:string;let value:unknown;
      try {raw=new TextDecoder('utf-8',{fatal:true}).decode(decoded(result.body,String(result.headers['content-encoding']??''),config.musicGoMaxResponseBytes));value=JSON.parse(raw);}
      catch {throw new ApiError(502,'upstream','Invalid upstream JSON response');}
      if(managed && unsafe(value,[managedCookie,...Object.values(cookieMap(managedCookie))])) throw new ApiError(502,'upstream','Unsafe managed response');
      setHeaders(res,result.headers,true,managed,prefix,target,Boolean(credentials));
      const success=status<400;
      return res.status(status).type('application/json').send('{"code":'+(success?0:-1)+',"msg":"'+(success?'OK':'Upstream request failed')+'","data":'+raw+',"success":'+success+'}');
    }
    if(managed) throw new ApiError(502,'upstream','Managed response must be JSON');
    setHeaders(res,result.headers,false,false,prefix,target,Boolean(credentials));
    // Native non-JSON bytes remain available; active content cannot execute in the Admin origin.
    res.set('Content-Security-Policy',"default-src 'none'; sandbox; frame-ancestors 'none'");
    res.set('X-Content-Type-Options','nosniff');
    return res.status(status).end(result.body);
  });
  return router;
}
