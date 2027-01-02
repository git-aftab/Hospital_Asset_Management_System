export class ApiError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;
  constructor(statusCode, message, code = 'REQUEST_ERROR', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
