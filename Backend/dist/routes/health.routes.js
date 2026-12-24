import { Router } from 'express';
import mongoose from 'mongoose';
export const healthRouter = Router();
healthRouter.get('/', (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({
        success: ready,
        data: {
            status: ready ? 'ok' : 'degraded',
            database: ready ? 'connected' : 'disconnected',
        },
    });
});
