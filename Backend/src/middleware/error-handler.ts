import { logger } from '../logger/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Route not found' },
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.statusCode)
    ? error.statusCode
    : error.code === 'LIMIT_FILE_SIZE'
      ? 413
      : 500;
  if (status >= 500)
    logger.error(
      { err: error, method: req.method, path: req.path },
      'Request failed',
    );
  else
    logger.warn(
      { method: req.method, path: req.path, code: error.code, message: error.message, details: error.details },
      'Request rejected',
    );
  res.status(status).json({
    success: false,
    error: {
      code: status >= 500 ? 'INTERNAL_ERROR' : (error.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : (error.code ?? 'REQUEST_ERROR')),
      message: status >= 500 ? 'An unexpected error occurred' : (error.code === 'LIMIT_FILE_SIZE' ? 'Evidence file must be 10 MB or smaller' : error.message),
      ...(status < 500 && error.details ? { details: error.details } : {}),
    },
  });
}
