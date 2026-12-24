import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { User } from '../models/user.js';
import { Notification } from '../models/notification.js';
import { WorkOrder } from '../models/work-order.js';
import { logger } from '../logger/logger.js';

const queueName = 'hems-sla-escalations';

export async function processSlaEscalations(now = new Date()) {
  const overdue = await WorkOrder.find({
    status: { $in: ['OPEN', 'ASSIGNED'] },
    acknowledgedAt: null,
    slaDueAt: { $lte: now },
    escalationLevel: 0,
  }).select('_id orgId assetId');

  for (const order of overdue) {
    const claimed = await WorkOrder.updateOne(
      { _id: order._id, orgId: order.orgId, escalationLevel: 0, acknowledgedAt: null },
      { $set: { escalationLevel: 1 } },
    );
    if (!claimed.modifiedCount) continue;
    const admins = await User.find({ orgId: order.orgId, role: 'ADMIN' }).select('_id');
    if (admins.length) {
      await Notification.insertMany(
        admins.map((admin) => ({
          orgId: order.orgId,
          userId: admin._id,
          workOrderId: order._id,
          type: 'SLA_ESCALATION',
          message: 'A breakdown ticket has passed its response SLA and needs biomedical head attention.',
        })),
      );
    }
  }
  return overdue.length;
}

export async function startSlaEscalationWorker() {
  if (!env.REDIS_URL) {
    if (env.NODE_ENV === 'production') throw new Error('REDIS_URL is required in production');
    logger.warn('SLA escalation worker disabled because REDIS_URL is not configured');
    return undefined;
  }
  const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue(queueName, { connection });
  const worker = new Worker(queueName, () => processSlaEscalations(), { connection });
  worker.on('failed', (job, error) => logger.error({ err: error, jobId: job?.id }, 'SLA escalation job failed'));
  await queue.add('check-overdue', {}, { repeat: { every: 60_000 }, jobId: 'check-overdue' });
  return { worker, queue, connection };
}
