import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, select: false },
    hospitalDetails: {
      name: { type: String, required: true, trim: true, maxlength: 160 },
      registrationNumber: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },
      registrationAuthority: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120,
      },
      hospitalType: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },
      yearEstablished: { type: Number, default: null },
      numberOfBeds: { type: Number, default: null },
      officialEmail: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        maxlength: 254,
      },
      contactNumber: {
        type: String,
        required: true,
        trim: true,
        maxlength: 30,
      },
      address: { type: String, required: true, trim: true, maxlength: 300 },
      city: { type: String, required: true, trim: true, maxlength: 120 },
      state: { type: String, required: true, trim: true, maxlength: 120 },
      pinCode: { type: String, required: true, trim: true, maxlength: 20 },
    },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true },
);

export const RegistrationSession = mongoose.model(
  'RegistrationSession',
  schema,
);
