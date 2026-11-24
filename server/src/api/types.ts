import type { Response } from 'express';

export type Outcome = 'success' | 'input' | 'cancelled' | 'upstream' | 'timeout' | 'credentials' | 'server';

export interface ApiResponse<T> {
  code: 0 | -1;
  msg: string;
  data: T;
  success: boolean;
}

export function respond<T>(res: Response, status: number, outcome: Outcome, msg: string, data: T): void {
  const success = outcome === 'success';
  res.locals.outcome = outcome;
  const payload: ApiResponse<T> = { code: success ? 0 : -1, msg, data, success };
  res.status(status).json(payload);
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly outcome: Outcome, message: string) {
    super(message);
  }
}
