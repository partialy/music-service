import type { Response } from 'express';
import { ApiCode, type FailureCode } from './codes';

export interface ValidationErrorData {
  fieldErrors: Record<string, string[]>;
}

export type ApiResponse<TData> =
  | { code: typeof ApiCode.Success; msg: string; data: TData; success: true }
  | { code: FailureCode; msg: string; data: null | ValidationErrorData; success: false };

export type Outcome = 'success' | 'input' | 'cancelled' | 'upstream' | 'timeout' | 'credentials' | 'server';

export function ok<TData>(data: TData, msg = 'OK'): ApiResponse<TData> {
  return { code: ApiCode.Success, msg, data, success: true };
}

export function respond<T>(res: Response, status: number, outcome: Outcome, msg: string, data: T): void {
  const success = outcome === 'success';
  res.locals.outcome = outcome;
  const payload = { code: success ? 0 : -1, msg, data, success };
  res.status(status).json(payload);
}

export class ApiError extends Error {
  public readonly code: FailureCode;
  public readonly data: ValidationErrorData | null;

  constructor(
    public readonly status: number,
    public readonly outcome: Outcome,
    message: string,
    options?: { code?: FailureCode; data?: ValidationErrorData | null },
  ) {
    super(message);
    this.code = options?.code ?? ApiCode.Failure;
    this.data = options?.data ?? null;
  }

  static validation(message: string, data: ValidationErrorData | null = null): ApiError {
    return new ApiError(400, 'input', message, { code: ApiCode.ValidationError, data });
  }

  static notFound(message = '资源不存在'): ApiError {
    return new ApiError(404, 'input', message, { code: ApiCode.NotFound });
  }
}
