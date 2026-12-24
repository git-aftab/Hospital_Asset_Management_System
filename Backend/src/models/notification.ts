import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organisation', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkOrder', required: true },
    type: { type: String, enum: ['SLA_ESCALATION'], required: true },
    message: { type: String, required: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, userId: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', schema);
