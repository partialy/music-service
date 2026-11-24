import type { Outcome } from '../../api/types';

export type Inputs = Record<string, unknown>;
export type Cookies = Record<string, string>;
export interface Result {
  status: number;
  data: unknown;
  outcome: Outcome;
  cookies?: string[];
}
export function record(value: unknown): Inputs {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Inputs : {};
}
export function cookieMap(value: unknown): Cookies {
  return Object.fromEntries(Object.entries(typeof value === 'string'
    ? Object.fromEntries(value.split(';').flatMap((pair) => {
      const index = pair.indexOf('=');
      return index > 0 ? [[pair.slice(0, index).trim(), pair.slice(index + 1).trim()]] : [];
    }))
    : record(value)).filter((entry): entry is [string, string] =>
      /^[\w!#$%&'*+.^`|~-]+$/.test(entry[0]) && typeof entry[1] === 'string' && !/[;\r\n]/.test(entry[1])));
}
export function upstreamResult(status: number, data: unknown, failed = false): Result {
  return { status, data: data ?? null, outcome: failed || status >= 400 ? 'upstream' : 'success' };
}
