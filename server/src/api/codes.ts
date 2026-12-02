export const ApiCode = {
  Success: 0,
  Failure: -1,
  ValidationError: 1001,
  NotFound: 1009,
  RateLimited: 1012,
} as const;

export type ApiCode = (typeof ApiCode)[keyof typeof ApiCode];
export type FailureCode = Exclude<ApiCode, typeof ApiCode.Success>;
