import { cookieMap } from '../../modules/music/types';

const SECRET_KEY_PATTERN = /^(cookie|cookies|set-cookie|authorization|token|access_token|refresh_token|client_secret|password|userid_token|user_token|musickey|qm_keyst|qqmusic_key|refresh_key|music_key|MUSIC_U|MUSIC_A|MUSIC_R|__csrf)$/i;

/**
 * 检查上游响应体是否泄露了托管凭据或敏感密钥字段。
 */
export function containsLeakedSecret(value: unknown, secrets: string[]): boolean {
  if (typeof value === 'string') {
    return secrets.some((secret) => secret.length >= 8 && value.includes(secret));
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsLeakedSecret(item, secrets));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).some(
      ([key, item]) => SECRET_KEY_PATTERN.test(key) || containsLeakedSecret(item, secrets),
    );
  }
  return false;
}

export function extractCredentialSecrets(credential: string): string[] {
  if (!credential) return [];
  return [credential, ...Object.values(cookieMap(credential))].filter((v) => v.length >= 8);
}
