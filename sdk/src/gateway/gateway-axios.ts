import axios, {
  AxiosHeaders,
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  buildCanonicalString,
  buildSignature,
  hexToBytes,
  randomNonce,
  utf8Decode,
  utf8Encode,
} from './gateway-crypto';

/**
 * 创建网关 axios 实例时使用的全局配置。
 */
export interface GatewayAxiosOptions {
  /** 网关基础地址，例如 `http://192.168.9.100:38080`。 */
  baseURL?: string;
  /** HMAC-SHA256 签名密钥，对应后端 `server.sign.key`。 */
  signKey: string;
  /** 业务方标识，对应后端 `server.sign.as`，默认 `yixivip`。 */
  signAs?: string;
  /** AES 请求加密密钥，hex 字符串，长度应为 32、48 或 64。 */
  aesKeyHex?: string;
  /** 是否默认自动解密网关加密响应，默认 `true`。 */
  defaultResponseDecrypt?: boolean;
  /** 自定义时间戳生成器，主要用于测试或时间同步场景。 */
  timestampFactory?: () => string;
  /** 自定义 nonce 生成器，主要用于测试。生产环境必须保证每次请求唯一。 */
  nonceFactory?: () => string;
  /** 输出签名调试信息；传函数时由调用方自行处理。 */
  debug?: boolean | ((info: GatewayDebugInfo) => void);
}

/**
 * 单次请求级别的网关配置。
 *
 * 放在 axios config 的 `gateway` 字段中，例如：
 *
 * ```ts
 * await http.post('/demo-service/echo', data, {
 *   gateway: { encryptRequest: true },
 * });
 * ```
 */
export interface GatewayAxiosRequestOptions {
  /** 跳过自动加签。仅白名单接口或特殊调试场景使用。 */
  skipSign?: boolean;
  /** 是否加密请求 body，默认关闭。开启后 SDK 会自动加 `enc=1`。 */
  encryptRequest?: boolean;
  /** 需要加密后追加到 query 的参数。当前后端要求它和 `encryptRequest=true` 一起使用。 */
  encryptedQuery?: QueryParamsLike;
  /** 对已有 `params` 或 URL query 中指定 key 的 value 做加密。 */
  encryptQueryKeys?: string[];
  /** 是否解密响应。默认继承全局配置。 */
  decryptResponse?: boolean;
  /** 是否请求网关跳过响应加密；启用后会写入请求头 `res-dec: 1`。 */
  resDec?: boolean;
  /** 是否为当前请求输出签名调试信息。 */
  debug?: boolean;
}

/**
 * 签名调试信息。
 *
 * 用于定位 401 签名失败，尤其是对照后端 DEBUG 日志里的 canonicalString。
 */
export interface GatewayDebugInfo {
  /** 本次请求参与签名的 canonicalString。 */
  canonical: string;
  /** 计算得到的签名值。 */
  signature: string;
  /** HTTP 方法。 */
  method: string;
  /** 合并 query 后的最终请求 URL。 */
  url: string;
  /** 参与 body hash 的实际字节长度。 */
  bodyHashInputLength: number;
}

/** query 参数值类型。`null` 和 `undefined` 会被忽略。 */
export type QueryValue = string | number | boolean | null | undefined;

/** SDK 支持的 query 参数输入格式。 */
export type QueryParamsLike = URLSearchParams | Record<string, QueryValue | QueryValue[]>;

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** 网关协议相关的单次请求配置。 */
    gateway?: GatewayAxiosRequestOptions;
    /** 兼容旧写法：等价于 `gateway.encryptRequest`。 */
    needEnc?: boolean;
    /** 兼容旧写法：等价于 `gateway.resDec`。 */
    resDec?: boolean;
  }
}

const DEFAULT_SIGN_AS = 'yixivip';
const JSON_CONTENT_TYPE = 'application/json';
type GatewayHeaders = InstanceType<typeof AxiosHeaders>;

/**
 * 创建已接入网关协议的 axios 实例。
 *
 * 实例会自动：
 * - 请求前计算 `t`、`n`、`s` 签名头；
 * - 在 `gateway.encryptRequest=true` 时加密请求体；
 * - 在响应带 `x-aes-key` 和 `{ enc: true, data }` 时自动解密。
 *
 * @param options 网关协议配置。
 * @param axiosConfig 传给 `axios.create` 的原生配置。
 * @returns 已安装网关拦截器的 axios 实例。
 */
export function createGatewayAxios(
  options: GatewayAxiosOptions,
  axiosConfig: AxiosRequestConfig = {},
): AxiosInstance {
  const instance = axios.create({
    baseURL: options.baseURL,
    ...axiosConfig,
  });
  attachGatewayInterceptors(instance, options);
  return instance;
}

/**
 * 给已有 axios 实例挂载网关请求/响应拦截器。
 *
 * 如果项目已经有统一 axios 实例，可以用这个方法接入，不必新建实例。
 *
 * @param instance 现有 axios 实例。
 * @param options 网关协议配置。
 */
export function attachGatewayInterceptors(instance: AxiosInstance, options: GatewayAxiosOptions): void {
  instance.interceptors.request.use((config) => prepareGatewayRequest(config, options));
  instance.interceptors.response.use((response) => decryptGatewayResponse(response, options));
}

async function prepareGatewayRequest(
  config: InternalAxiosRequestConfig,
  options: GatewayAxiosOptions,
): Promise<InternalAxiosRequestConfig> {
  const gateway = normalizeGatewayOptions(config);
  const method = (config.method ?? 'GET').toUpperCase();
  const url = buildRequestUrl(config, options);
  const headers = AxiosHeaders.from(config.headers);

  appendParams(url.searchParams, config.params as QueryParamsLike | undefined);
  config.params = undefined;

  if (gateway.resDec) {
    headers.set('res-dec', '1');
  }

  const aesKeyBytes = options.aesKeyHex ? hexToBytes(options.aesKeyHex) : undefined;
  const hasEncryptedQuery = hasQueryParams(gateway.encryptedQuery);
  const shouldEncryptExistingQuery = (gateway.encryptQueryKeys?.length ?? 0) > 0;
  const shouldSetEncFlag = gateway.encryptRequest || hasEncryptedQuery || shouldEncryptExistingQuery;

  if ((hasEncryptedQuery || shouldEncryptExistingQuery) && !gateway.encryptRequest) {
    throw new Error('加密 query 必须同时设置 gateway.encryptRequest=true，因为当前网关会同时解密 query 和 body');
  }

  if (shouldSetEncFlag) {
    if (!aesKeyBytes || !options.aesKeyHex) {
      throw new Error('启用请求加密时必须配置 aesKeyHex');
    }
    url.searchParams.set('enc', '1');
    await encryptQueryParams(url.searchParams, gateway, aesKeyBytes);
    headers.set('x-aes-key', options.aesKeyHex);
  }

  const serialized = await serializeBodyForGateway(config.data, headers, {
    encryptRequest: gateway.encryptRequest === true,
    aesKeyBytes,
  });
  config.data = serialized.data;
  config.headers = headers;

  if (!gateway.skipSign) {
    const timestamp = options.timestampFactory?.() ?? Date.now().toString();
    const nonce = options.nonceFactory?.() ?? randomNonce();
    const signInput = {
      method,
      url,
      bodyBytes: serialized.bodyBytes,
      timestamp,
      nonce,
      as: options.signAs ?? DEFAULT_SIGN_AS,
      secret: options.signKey,
    };
    const signature = await buildSignature(signInput);
    headers.set('t', timestamp);
    headers.set('n', nonce);
    headers.set('s', signature);

    if (options.debug || gateway.debug) {
      emitDebug(options, {
        canonical: await buildCanonicalString(signInput),
        signature,
        method,
        url: url.toString(),
        bodyHashInputLength: serialized.bodyBytes.byteLength,
      });
    }
  }

  applyUrlToConfig(config, url);
  return config;
}

async function decryptGatewayResponse<T = unknown>(
  response: AxiosResponse<T>,
  options: GatewayAxiosOptions,
): Promise<AxiosResponse<T>> {
  const gateway = normalizeGatewayOptions(response.config);
  const shouldDecrypt = gateway.decryptResponse ?? options.defaultResponseDecrypt ?? true;
  if (!shouldDecrypt || gateway.resDec) {
    return response;
  }

  const keyHex = getHeader(response.headers, 'x-aes-key');
  if (!keyHex) {
    return response;
  }

  const envelope = parseEnvelope(response.data);
  if (!envelope || envelope.enc !== true || typeof envelope.data !== 'string') {
    return response;
  }

  const plain = await aesGcmDecrypt(hexToBytes(keyHex), envelope.data);
  const text = utf8Decode(plain);
  response.data = parseJsonOrText(text) as T;
  return response;
}

function normalizeGatewayOptions(config: AxiosRequestConfig): GatewayAxiosRequestOptions {
  return {
    ...config.gateway,
    encryptRequest: config.gateway?.encryptRequest ?? config.needEnc ?? false,
    resDec: config.gateway?.resDec ?? config.resDec ?? false,
  };
}

function buildRequestUrl(config: InternalAxiosRequestConfig, options: GatewayAxiosOptions): URL {
  const rawUrl = config.url ?? '';
  const baseURL = config.baseURL ?? options.baseURL ?? browserOrigin();
  return new URL(rawUrl, baseURL);
}

function applyUrlToConfig(config: InternalAxiosRequestConfig, url: URL): void {
  const baseURL = config.baseURL;
  if (baseURL && sameOriginAndBase(url, baseURL)) {
    config.url = `${url.pathname}${url.search}`;
    return;
  }
  config.baseURL = undefined;
  config.url = url.toString();
}

function sameOriginAndBase(url: URL, baseURL: string): boolean {
  try {
    const base = new URL(baseURL, browserOrigin());
    return url.origin === base.origin;
  } catch {
    return false;
  }
}

function browserOrigin(): string {
  return typeof location === 'undefined' ? 'http://localhost' : location.origin;
}

async function serializeBodyForGateway(
  data: unknown,
  headers: GatewayHeaders,
  options: { encryptRequest: boolean; aesKeyBytes?: Uint8Array },
): Promise<{ data: unknown; bodyBytes: Uint8Array }> {
  if (options.encryptRequest) {
    if (!options.aesKeyBytes) {
      throw new Error('encryptRequest=true 时必须提供 AES 密钥');
    }
    if (data == null) {
      throw new Error('encryptRequest=true 时请求体不能为空；当前网关会拒绝 enc=1 且空 body 的请求');
    }
    const plainBytes = await dataToBytes(data, headers, true);
    const cipher = await aesGcmEncrypt(options.aesKeyBytes, plainBytes);
    const bodyText = JSON.stringify({ data: cipher });
    headers.set('content-type', JSON_CONTENT_TYPE);
    return { data: bodyText, bodyBytes: utf8Encode(bodyText) };
  }

  if (data == null) {
    return { data: undefined, bodyBytes: new Uint8Array() };
  }

  const bodyBytes = await dataToBytes(data, headers, false);
  return { data: normalizeOutgoingData(data, headers), bodyBytes };
}

async function dataToBytes(data: unknown, headers: GatewayHeaders, encryptPlainBody: boolean): Promise<Uint8Array> {
  if (typeof data === 'string') {
    return utf8Encode(data);
  }
  if (data instanceof URLSearchParams) {
    return utf8Encode(data.toString());
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return new Uint8Array(await data.arrayBuffer());
  }
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    throw new Error('暂不支持对 FormData 自动加签，因为 multipart boundary 会在 axios 发送前才生成，无法稳定计算 body hash');
  }
  if (isPlainObject(data) || Array.isArray(data) || encryptPlainBody) {
    const text = JSON.stringify(data);
    headers.set('content-type', getHeader(headers, 'content-type') ?? JSON_CONTENT_TYPE);
    return utf8Encode(text);
  }
  throw new Error(`暂不支持该请求体类型的网关加签：${Object.prototype.toString.call(data)}`);
}

function normalizeOutgoingData(data: unknown, headers: GatewayHeaders): unknown {
  if (isPlainObject(data) || Array.isArray(data)) {
    headers.set('content-type', getHeader(headers, 'content-type') ?? JSON_CONTENT_TYPE);
    return JSON.stringify(data);
  }
  return data;
}

async function encryptQueryParams(
  searchParams: URLSearchParams,
  gateway: GatewayAxiosRequestOptions,
  aesKeyBytes: Uint8Array,
): Promise<void> {
  if (gateway.encryptQueryKeys?.length) {
    for (const key of gateway.encryptQueryKeys) {
      const values = searchParams.getAll(key);
      if (values.length === 0) {
        continue;
      }
      searchParams.delete(key);
      for (const value of values) {
        searchParams.append(key, await aesGcmEncrypt(aesKeyBytes, utf8Encode(value)));
      }
    }
  }

  if (gateway.encryptedQuery) {
    const encrypted = new URLSearchParams();
    appendParams(encrypted, gateway.encryptedQuery);
    for (const [key, value] of encrypted.entries()) {
      searchParams.append(key, await aesGcmEncrypt(aesKeyBytes, utf8Encode(value)));
    }
  }
}

function appendParams(target: URLSearchParams, params?: QueryParamsLike): void {
  if (!params) {
    return;
  }
  if (params instanceof URLSearchParams) {
    for (const [key, value] of params.entries()) {
      target.append(key, value);
    }
    return;
  }
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue == null) {
      continue;
    }
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    for (const value of values) {
      if (value == null) {
        continue;
      }
      target.append(key, String(value));
    }
  }
}

function hasQueryParams(params?: QueryParamsLike): boolean {
  if (!params) {
    return false;
  }
  if (params instanceof URLSearchParams) {
    return [...params.keys()].length > 0;
  }
  return Object.values(params).some((value) => {
    if (Array.isArray(value)) {
      return value.some((item) => item != null);
    }
    return value != null;
  });
}

function parseEnvelope(data: unknown): { enc?: boolean; data?: unknown } | null {
  if (typeof data === 'string') {
    return parseJsonOrNull(data);
  }
  if (data instanceof ArrayBuffer) {
    return parseJsonOrNull(utf8Decode(new Uint8Array(data)));
  }
  if (ArrayBuffer.isView(data)) {
    return parseJsonOrNull(utf8Decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)));
  }
  if (data && typeof data === 'object') {
    return data as { enc?: boolean; data?: unknown };
  }
  return null;
}

function parseJsonOrNull(text: string): { enc?: boolean; data?: unknown } | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseJsonOrText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function getHeader(headers: unknown, name: string): string | undefined {
  if (headers && typeof headers === 'object' && 'get' in headers) {
    const getter = (headers as { get?: (headerName: string) => unknown }).get;
    const value = typeof getter === 'function' ? getter.call(headers, name) : undefined;
    return value == null ? undefined : value.toString();
  }
  if (headers && typeof headers === 'object') {
    const record = headers as Record<string, unknown>;
    const direct = record[name] ?? record[name.toLowerCase()] ?? record[name.toUpperCase()];
    if (direct == null) {
      return undefined;
    }
    return Array.isArray(direct) ? String(direct[0]) : String(direct);
  }
  return undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === '[object Object]';
}

function emitDebug(options: GatewayAxiosOptions, info: GatewayDebugInfo): void {
  if (typeof options.debug === 'function') {
    options.debug(info);
    return;
  }
  if (options.debug) {
    console.debug('[gateway-sdk]', info);
  }
}
