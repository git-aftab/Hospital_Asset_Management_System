import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
    },
    building: { type: String, required: true, trim: true },
    floor: { type: String, required: true, trim: true },
    room: { type: String, required: true, trim: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, building: 1, floor: 1, room: 1 }, { unique: true });
export const Location = mongoose.model('Location', schema);
