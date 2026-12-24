import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../db/database.js';
import { Organisation } from '../models/organisation.js';
import { User } from '../models/user.js';
import { logger } from '../logger/logger.js';

const orgId = process.env.ORGANISATION_ID?.trim();
const name = process.env.ADMIN_NAME?.trim();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

try {
  if (!orgId || !mongoose.isValidObjectId(orgId)) throw new Error('A valid ORGANISATION_ID is required.');
  if (!name || !email || !password || password.length < 12) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 12 characters) are required.');
  }
  await connectDatabase();
  const organisation = await Organisation.findById(orgId);
  if (!organisation) throw new Error('Organisation was not found. Create the organisation first.');
  const existing = await User.findOne({ orgId: organisation._id, email });
  if (existing) throw new Error('A user with this email already exists in the organisation.');
  const user = await User.create({
    orgId: organisation._id,
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'ADMIN',
  });
  logger.info({ organisationId: organisation.id, userId: user.id }, 'Initial administrator created');
} catch (error) {
  logger.error({ err: error }, 'Administrator initialization failed');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
