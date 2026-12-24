import mongoose from 'mongoose';
const schema = new mongoose.Schema(
  { name: { type: String, required: true, trim: true, maxlength: 160 } },
  { timestamps: true },
);
export const Organisation = mongoose.model('Organisation', schema);
