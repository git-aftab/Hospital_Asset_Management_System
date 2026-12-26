import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    registrationNumber: { type: String, trim: true, maxlength: 100 },
    registrationAuthority: { type: String, trim: true, maxlength: 120 },
    hospitalType: { type: String, trim: true, maxlength: 100 },
    yearEstablished: { type: Number, min: 1800, max: 2200, default: null },
    numberOfBeds: { type: Number, min: 0, default: null },
    officialEmail: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    contactNumber: { type: String, trim: true, maxlength: 30 },
    address: { type: String, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 120 },
    state: { type: String, trim: true, maxlength: 120 },
    pinCode: { type: String, trim: true, maxlength: 20 },
    registrationStatus: {
      type: String,
      enum: ['PENDING_ADMIN', 'ACTIVE'],
      default: 'ACTIVE',
      index: true,
    },
    registrationExpiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index(
  { registrationExpiresAt: 1 },
  {
    expireAfterSeconds: 0,
    partialFilterExpression: { registrationStatus: 'PENDING_ADMIN' },
  },
);
export const Organisation = mongoose.model('Organisation', schema);
