export const ApiCode = {
  SUCCESS: 0,
  FAIL: -1,
  VALIDATION_ERROR: 1001,
  NOT_FOUND: 1009,
  RATE_LIMITED: 1012,
} as const;

export type ApiCode = (typeof ApiCode)[keyof typeof ApiCode];

export interface ValidationErrorData {
  fieldErrors: Record<string, string[]>;
}

export interface ApiSuccessResponse<TData> {
  code: 0;
  msg: string;
  data: TData;
  success: true;
}

export interface ApiValidationErrorResponse {
  code: typeof ApiCode.VALIDATION_ERROR;
  msg: string;
  data: ValidationErrorData;
  success: false;
}

export interface ApiGeneralErrorResponse {
  code: Exclude<ApiCode | number, 0 | typeof ApiCode.VALIDATION_ERROR>;
  msg: string;
  data: null;
  success: false;
}

export type ApiResponse<TData> =
  | ApiSuccessResponse<TData>
  | ApiValidationErrorResponse
  | ApiGeneralErrorResponse;

export interface PageQuery {
  offset: number;
  limit: number;
}

export interface PageData<TItem> {
  list: TItem[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}
