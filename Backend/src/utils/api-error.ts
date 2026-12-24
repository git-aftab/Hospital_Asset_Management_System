export class ApiError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode, message, code = 'REQUEST_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}
