/**
 * 可被 SDK 当作字节数组处理的数据来源。
 *
 * 浏览器里的 `ArrayBuffer`、`Uint8Array`、`DataView` 等二进制结构都可以传入。
 */
export type ByteSource = ArrayBuffer | ArrayBufferView | Uint8Array;

/**
 * 网关 v2 签名参数。
 *
 * `bodyBytes` 必须是最终实际发送的请求体字节；加密请求时应传
 * `{"data":"<cipher>"}` 这段密文包装后的 JSON 字节，而不是明文 body。
 */
export interface SignatureInput {
  /** HTTP 方法，会在签名前转换为大写。 */
  method: string;
  /** 完整 URL 或相对路径；签名只使用 path 和 query。 */
  url: string | URL;
  /** 实际发送的请求体字节。无 body 时可以省略。 */
  bodyBytes?: Uint8Array;
  /** 毫秒时间戳字符串，对应请求头 `t`。 */
  timestamp: string;
  /** 单次请求随机串，对应请求头 `n`。 */
  nonce: string;
  /** 业务方标识，对应后端 `server.sign.as`。 */
  as: string;
  /** HMAC-SHA256 签名密钥，对应后端 `server.sign.key`。 */
  secret: string;
}

/**
 * 构造 canonicalString 所需参数。
 *
 * 与 {@link SignatureInput} 相同，但不需要签名密钥。
 */
export interface CanonicalInput extends Omit<SignatureInput, 'secret'> {}

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder();
const AES_KEY_LENGTHS = new Set([16, 24, 32]);

/**
 * 将字符串按 UTF-8 编码为字节数组。
 *
 * @param value 待编码字符串。
 * @returns UTF-8 字节数组。
 */
export function utf8Encode(value: string): Uint8Array {
  return UTF8_ENCODER.encode(value);
}

/**
 * 将 UTF-8 字节数组解码为字符串。
 *
 * @param bytes UTF-8 字节数组。
 * @returns 解码后的字符串。
 */
export function utf8Decode(bytes: Uint8Array): string {
  return UTF8_DECODER.decode(bytes);
}

/**
 * 将常见二进制输入规范化为 `Uint8Array`。
 *
 * @param source 二进制输入。
 * @returns 与输入共享底层内存的 `Uint8Array` 视图。
 */
export function toUint8Array(source: ByteSource): Uint8Array {
  if (source instanceof Uint8Array) {
    return source;
  }
  if (source instanceof ArrayBuffer) {
    return new Uint8Array(source);
  }
  return new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
}

/**
 * 将 hex 字符串转换为字节数组。
 *
 * @param hex hex 字符串，长度必须为偶数。
 * @returns 转换后的字节数组。
 * @throws 当字符串不是合法 hex 时抛出错误。
 */
export function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.trim();
  if (normalized.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(normalized)) {
    throw new Error('无效的 hex 字符串');
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * 将字节数组转换为小写 hex 字符串。
 *
 * @param bytes 字节数组。
 * @returns 小写 hex 字符串。
 */
export function bytesToHex(bytes: ByteSource): string {
  return Array.from(toUint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * 将字节数组编码为 Base64URL 字符串。
 *
 * 输出不带 `=` padding，符合当前网关 AES-GCM 报文格式。
 *
 * @param bytes 字节数组。
 * @returns Base64URL 字符串。
 */
export function base64UrlEncode(bytes: ByteSource): string {
  return bytesToBase64(toUint8Array(bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * 将 Base64URL 字符串解码为字节数组。
 *
 * 兼容不带 padding 的 Base64URL。
 *
 * @param value Base64URL 字符串。
 * @returns 解码后的字节数组。
 */
export function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return base64ToBytes(padded);
}

/**
 * 按 Java `URLEncoder.encode(value, UTF_8)` 的规则编码 query key/value。
 *
 * 这与普通 `encodeURIComponent` 不完全相同：空格会变成 `+`，`~` 会变成 `%7E`。
 * 签名 canonicalQuery 必须使用此规则才能和后端一致。
 *
 * @param value 待编码字符串。
 * @returns Java URLEncoder 风格的编码结果。
 */
export function javaUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/[!'()~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * 构造参与签名的规范化 query 字符串。
 *
 * 会排除协议字段 `s`、`t`、`n`、`enc`，其余参数按 key 字典序排序；
 * 同一个 key 的多个 value 也会按字典序排序。
 *
 * @param searchParams URL query 参数。
 * @returns canonicalString 第 4 行的 sortedQuery。
 */
export function canonicalQuery(searchParams: URLSearchParams): string {
  const reserved = new Set(['s', 't', 'n', 'enc']);
  const keys = [...new Set([...searchParams.keys()])]
    .filter((key) => !reserved.has(key))
    .sort();
  const parts: string[] = [];

  for (const key of keys) {
    const values = searchParams.getAll(key).sort();
    if (values.length === 0) {
      parts.push(javaUrlEncode(key));
      continue;
    }
    for (const value of values) {
      parts.push(`${javaUrlEncode(key)}=${javaUrlEncode(value ?? '')}`);
    }
  }

  return parts.join('&');
}

/**
 * 构造网关 v2 签名用 canonicalString。
 *
 * 返回内容固定为 8 行：协议版本、方法、path、规范化 query、body hash、时间戳、nonce、as。
 * 调试签名失败时，可以把该字符串和后端 DEBUG 日志里的 canonicalString 对照。
 *
 * @param input canonicalString 输入参数。
 * @returns canonicalString。
 */
export async function buildCanonicalString(input: CanonicalInput): Promise<string> {
  const url = normalizeUrl(input.url);
  const bodyBytes = input.bodyBytes ?? new Uint8Array();
  return [
    'v2',
    input.method.toUpperCase(),
    url.pathname,
    canonicalQuery(url.searchParams),
    await sha256Base64(bodyBytes),
    input.timestamp,
    input.nonce,
    input.as,
  ].join('\n');
}

/**
 * 计算网关 v2 HMAC-SHA256 签名。
 *
 * @param input 签名输入参数。
 * @returns 标准 Base64 编码的签名值，可写入请求头 `s`。
 */
export async function buildSignature(input: SignatureInput): Promise<string> {
  const canonical = await buildCanonicalString(input);
  return hmacSha256Base64(input.secret, canonical);
}

/**
 * 计算 SHA-256 摘要并返回标准 Base64。
 *
 * 空字节数组会按网关协议返回空字符串，而不是空内容的 SHA-256。
 *
 * @param bytes 待计算摘要的字节数组。
 * @returns 标准 Base64 摘要。
 */
export async function sha256Base64(bytes: ByteSource): Promise<string> {
  const raw = toUint8Array(bytes);
  if (raw.byteLength === 0) {
    return '';
  }
  const digest = await getSubtle().digest('SHA-256', toWebCryptoBuffer(raw));
  return bytesToBase64(new Uint8Array(digest));
}

/**
 * 计算 HMAC-SHA256 并返回标准 Base64。
 *
 * @param secret HMAC 密钥字符串，按 UTF-8 编码。
 * @param message 待签名文本。
 * @returns 标准 Base64 签名。
 */
export async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  const key = await getSubtle().importKey(
    'raw',
    toWebCryptoBuffer(utf8Encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await getSubtle().sign('HMAC', key, toWebCryptoBuffer(utf8Encode(message)));
  return bytesToBase64(new Uint8Array(signature));
}

/**
 * 使用 AES-GCM 加密字节数组。
 *
 * 输出格式为 `Base64URL(IV(12) || Ciphertext || Tag(16))`，与网关 v2 协议一致。
 *
 * @param rawKey AES 原始密钥，长度必须为 16、24 或 32 字节。
 * @param plain 明文字节。
 * @returns Base64URL 密文。
 * @throws 当 AES 密钥长度不合法或 Web Crypto 不可用时抛出错误。
 */
export async function aesGcmEncrypt(rawKey: ByteSource, plain: ByteSource): Promise<string> {
  const keyBytes = validateAesKey(rawKey);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await importAesKey(keyBytes, ['encrypt']);
  const cipherWithTag = new Uint8Array(
    await getSubtle().encrypt(
      { name: 'AES-GCM', iv: toWebCryptoBuffer(iv), tagLength: 128 },
      key,
      toWebCryptoBuffer(plain),
    ),
  );
  const combined = new Uint8Array(iv.length + cipherWithTag.length);
  combined.set(iv, 0);
  combined.set(cipherWithTag, iv.length);
  return base64UrlEncode(combined);
}

/**
 * 使用 AES-GCM 解密网关 v2 密文。
 *
 * @param rawKey AES 原始密钥，长度必须为 16、24 或 32 字节。
 * @param cipher `Base64URL(IV || Ciphertext || Tag)` 格式密文。
 * @returns 解密后的明文字节。
 * @throws 当密文长度、密钥长度或认证标签不合法时抛出错误。
 */
export async function aesGcmDecrypt(rawKey: ByteSource, cipher: string): Promise<Uint8Array> {
  const keyBytes = validateAesKey(rawKey);
  const combined = base64UrlDecode(cipher);
  if (combined.byteLength <= 12 + 16) {
    throw new Error('密文长度过短，无法解析 IV 和认证标签');
  }
  const iv = combined.slice(0, 12);
  const cipherWithTag = combined.slice(12);
  const key = await importAesKey(keyBytes, ['decrypt']);
  const plain = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: toWebCryptoBuffer(iv), tagLength: 128 },
    key,
    toWebCryptoBuffer(cipherWithTag),
  );
  return new Uint8Array(plain);
}

/**
 * 生成单次请求 nonce。
 *
 * 优先使用 `crypto.randomUUID()` 去掉横线；不支持时退化为 16 字节随机 hex。
 *
 * @returns nonce 字符串。
 */
export function randomNonce(): string {
  if (typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return bytesToHex(bytes);
}

function normalizeUrl(url: string | URL): URL {
  if (url instanceof URL) {
    return new URL(url.toString());
  }
  const base = typeof location === 'undefined' ? 'http://localhost' : location.origin;
  return new URL(url, base);
}

function validateAesKey(rawKey: ByteSource): Uint8Array {
  const bytes = toUint8Array(rawKey);
  if (!AES_KEY_LENGTHS.has(bytes.byteLength)) {
    throw new Error(`AES 密钥长度不合法，当前为 ${bytes.byteLength} 字节，必须是 16、24 或 32 字节`);
  }
  return bytes;
}

function importAesKey(rawKey: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  return getSubtle().importKey('raw', toWebCryptoBuffer(rawKey), 'AES-GCM', false, usages);
}

function toWebCryptoBuffer(source: ByteSource): ArrayBuffer {
  const bytes = toUint8Array(source);
  const buffer = bytes.buffer;
  if (buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === buffer.byteLength) {
    return buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function getSubtle(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('当前环境不可用 Web Crypto API；浏览器中请使用 HTTPS 或 localhost');
  }
  return globalThis.crypto.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
