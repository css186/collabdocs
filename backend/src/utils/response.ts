export interface ApiResponse<T> {
  code: string;
  message: string | null;
  data: T | null;
}

export function successResponse<T>(data: T, message: string | null = null): ApiResponse<T> {
  return {
    code: "SUCCESS",
    message,
    data,
  };
}

export function errorResponse(code: string, message: string): ApiResponse<null> {
  return {
    code,
    message,
    data: null,
  };
}
