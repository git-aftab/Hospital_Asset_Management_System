import pino from 'pino';
import { env } from '../config/env.js';
export const logger = pino({
    level: env.LOG_LEVEL,
    base: null,
    redact: [
        'req.headers.cookie',
        'req.headers.authorization',
        'password',
        'passwordHash',
        'token',
    ],
});
