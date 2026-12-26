import mongoose from 'mongoose';
const schema = new mongoose.Schema({
    orgId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organisation',
        required: true,
        index: true,
    },
    assetCode: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    model: { type: String, trim: true, default: '' },
    serial: { type: String, trim: true, default: '' },
    locationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Location',
        required: true,
    },
    status: {
        type: String,
        enum: ['ACTIVE', 'MAINTENANCE', 'RETIRED'],
        default: 'ACTIVE',
        required: true,
    },
    riskClass: { type: String, enum: ['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW'], default: 'MEDIUM', required: true },
    safetyState: { type: String, enum: ['SAFE', 'QUARANTINED', 'CONDEMNED'], default: 'SAFE', required: true },
    purchaseCost: { type: Number, min: 0, default: null },
    warrantyEnd: { type: Date, default: null },
    nextMaintenanceAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ orgId: 1, assetCode: 1 }, { unique: true });
schema.index({
    orgId: 1,
    name: 'text',
    assetCode: 'text',
    model: 'text',
    serial: 'text',
});
export const Asset = mongoose.model('Asset', schema);
