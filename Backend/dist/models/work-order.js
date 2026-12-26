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
        enum: ['OPEN', 'ASSIGNED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'REPAIR_COMPLETE', 'CLOSED'],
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
    priority: { type: String, enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'], default: 'NORMAL' },
    slaDueAt: { type: Date, required: true },
    acknowledgedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    repairCompletedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
    escalationLevel: { type: Number, default: 0 },
    safetyNotes: { type: String, default: '' },
    partsUsed: [{ name: { type: String, required: true }, quantity: { type: Number, required: true, min: 0 } }],
    labourMinutes: { type: Number, min: 0, default: 0 },
    downtimeMinutes: { type: Number, min: 0, default: 0 },
    attachments: [{
            fileName: { type: String, required: true },
            contentType: { type: String, required: true },
            storagePath: { type: String, required: true },
            uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
            uploadedAt: { type: Date, default: Date.now },
        }],
    diagnosis: { type: String, default: '' },
    safetyCheck: { type: Boolean, default: false },
    reportedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ orgId: 1, status: 1, reportedAt: -1 });
schema.set('toJSON', {
    transform: (_document, ret) => {
        for (const attachment of ret.attachments ?? [])
            delete attachment.storagePath;
        return ret;
    },
});
export const WorkOrder = mongoose.model('WorkOrder', schema);
