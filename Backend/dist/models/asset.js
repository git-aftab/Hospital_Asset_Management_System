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
    category: { type: String, required: true, trim: true, maxlength: 120 },
    manufacturer: { type: String, trim: true, default: '', maxlength: 120 },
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
    riskClass: { type: String, enum: ['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW'], required: true },
    safetyState: { type: String, enum: ['SAFE', 'QUARANTINED', 'CONDEMNED'], default: 'SAFE', required: true },
    purchaseDate: { type: Date, default: null },
    purchaseCost: { type: Number, min: 0, default: null },
    accessories: { type: String, trim: true, default: '', maxlength: 2000 },
    warrantyEnd: { type: Date, default: null },
    amcVendor: { type: String, trim: true, default: '', maxlength: 160 },
    amcStart: { type: Date, default: null },
    amcEnd: { type: Date, default: null },
    nextMaintenanceAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
}, { timestamps: true });
const dayNumber = (value) => {
    const date = new Date(value);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};
const todayNumber = () => dayNumber(new Date());
schema.virtual('warrantyStatus').get(function () {
    if (!this.warrantyEnd)
        return 'NO_WARRANTY';
    return dayNumber(this.warrantyEnd) >= todayNumber() ? 'ACTIVE_WARRANTY' : 'EXPIRED_WARRANTY';
});
schema.virtual('amcStatus').get(function () {
    if (!this.amcStart || !this.amcEnd)
        return 'NO_AMC';
    const today = todayNumber();
    if (dayNumber(this.amcEnd) < today)
        return 'EXPIRED_AMC';
    if (dayNumber(this.amcStart) <= today)
        return 'ACTIVE_AMC';
    return 'NO_AMC';
});
schema.set('toJSON', { virtuals: true });
schema.index({ orgId: 1, assetCode: 1 }, { unique: true });
schema.index({
    orgId: 1,
    name: 'text',
    assetCode: 'text',
    category: 'text',
    manufacturer: 'text',
    model: 'text',
    serial: 'text',
});
export const Asset = mongoose.model('Asset', schema);
