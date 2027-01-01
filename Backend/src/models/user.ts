import mongoose from 'mongoose';
import { ROLES } from '../constants/roles.js';
const schema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organisation',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    department: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, email: 1 }, { unique: true });
export const User = mongoose.model('User', schema);
