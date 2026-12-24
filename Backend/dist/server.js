import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './logger/logger.js';
import { connectDatabase, disconnectDatabase } from './db/database.js';
await connectDatabase();
const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'API listening'));
async function shutdown(signal) {
    logger.info({ signal }, 'Shutting down');
    server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
    });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
