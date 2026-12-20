import { logger } from '../logger/logger.js';

export function notFoundHandler(req, res) {
  res
    .status(404)
    .json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  if (status >= 500)
    logger.error(
      { err: error, method: req.method, path: req.path },
      'Request failed',
    );
  res
    .status(status)
    .json({
      success: false,
      error: {
        code:
          status >= 500 ? 'INTERNAL_ERROR' : (error.code ?? 'REQUEST_ERROR'),
        message: status >= 500 ? 'An unexpected error occurred' : error.message,
      },
    });
}
