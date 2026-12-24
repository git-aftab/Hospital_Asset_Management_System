import mongoose from 'mongoose';
const schema = new mongoose.Schema({
    orgId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organisation',
        required: true,
        index: true,
    },
    assetId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Asset',
        required: true,
    },
    fault: { type: String, required: true, trim: true, maxlength: 2000 },
    urgency: {
        type: String,
        enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'],
        default: 'NORMAL',
    },
    status: {
        type: String,
        enum: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REPAIR_COMPLETE', 'CLOSED'],
        default: 'OPEN',
    },
    reportedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },
    diagnosis: { type: String, default: '' },
    safetyCheck: { type: Boolean, default: false },
    reportedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ orgId: 1, status: 1, reportedAt: -1 });
export const WorkOrder = mongoose.model('WorkOrder', schema);
