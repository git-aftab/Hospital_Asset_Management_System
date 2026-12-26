import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './logger/logger.js';
import { healthRouter } from './routes/health.routes.js';
import { apiRouter } from './routes/api.routes.js';
import { notFoundHandler, errorHandler } from './middleware/error-handler.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN ?? false, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(
  pinoHttp({
    logger,
    quietReqLogger: true,
    quietResLogger: true,
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, path: req.url?.split('?')[0] }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customSuccessMessage: (req) => `${req.method} ${req.url?.split('?')[0]} completed`,
    customErrorMessage: (req, _res, error) => `${req.method} ${req.url?.split('?')[0]} failed: ${error.message}`,
  }),
);
app.get('/health', (req, res) =>
  res.json({ success: true, data: { status: 'ok' } }),
);
app.use('/v1/health', healthRouter);
app.use('/v1', apiRouter);
app.use(notFoundHandler);
app.use(errorHandler);
