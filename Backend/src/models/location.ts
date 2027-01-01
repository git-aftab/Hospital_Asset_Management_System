import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    building: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true, maxlength: 120 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    // Kept for older location records and the existing unique index.
    floor: { type: String, trim: true, default: '' },
    room: { type: String, trim: true, default: '' },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, building: 1, floor: 1, room: 1 }, { unique: true });
export const Location = mongoose.model('Location', schema);
