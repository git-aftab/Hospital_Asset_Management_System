import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './logger/logger.js';
import { connectDatabase, disconnectDatabase } from './db/database.js';
import { startSlaEscalationWorker } from './jobs/sla-escalation.js';
await connectDatabase();
const slaWorker = await startSlaEscalationWorker();
const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'API listening'));
async function shutdown(signal) {
    logger.info({ signal }, 'Shutting down');
    server.close(async () => {
        await slaWorker?.worker.close();
        await slaWorker?.queue.close();
        await slaWorker?.connection.quit();
        await disconnectDatabase();
        process.exit(0);
    });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
