import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { Organisation } from '../models/organisation.js';
import { RegistrationSession } from '../models/registration-session.js';
import { User } from '../models/user.js';
import { ApiError } from '../utils/api-error.js';

const REGISTRATION_WINDOW_MS = 10 * 60 * 1000;
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const escapedRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function findExistingHospital(name: string) {
  return Organisation.findOne({
    name: { $regex: `^${escapedRegex(name.trim())}$`, $options: 'i' },
    registrationStatus: { $ne: 'PENDING_ADMIN' },
  });
}

async function removeExpiredPendingHospitals(now: Date) {
  await RegistrationSession.deleteMany({ expiresAt: { $lte: now } });
  const expired = await Organisation.find({
    registrationStatus: 'PENDING_ADMIN',
    registrationExpiresAt: { $lte: now },
  }).select('_id');
  if (!expired.length) return;
  const ids = expired.map(({ _id }) => _id);
  await User.deleteMany({ orgId: { $in: ids } });
  await Organisation.deleteMany({
    _id: { $in: ids },
    registrationStatus: 'PENDING_ADMIN',
  });
}

export async function startHospitalRegistration(
  hospitalDetails,
  now = new Date(),
) {
  await removeExpiredPendingHospitals(now);
  if (await findExistingHospital(hospitalDetails.name)) {
    throw new ApiError(
      409,
      'A hospital with this name is already registered',
      'HOSPITAL_ALREADY_REGISTERED',
    );
  }

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + REGISTRATION_WINDOW_MS);
  await RegistrationSession.create({
    tokenHash: hashToken(token),
    hospitalDetails,
    expiresAt,
  });
  return { token, expiresAt };
}

async function getValidRegistration(token: string, now = new Date()) {
  const tokenHash = hashToken(token);
  const session = await RegistrationSession.findOne({
    tokenHash,
    expiresAt: { $gt: now },
  });
  if (session) return session;
  await RegistrationSession.deleteOne({ tokenHash });
  throw new ApiError(
    410,
    'This hospital registration expired. Please start again.',
    'REGISTRATION_EXPIRED',
  );
}

export async function resumeHospitalRegistration(
  token: string,
  now = new Date(),
) {
  const session = await getValidRegistration(token, now);
  return {
    hospitalDetails: session.hospitalDetails,
    expiresAt: session.expiresAt,
  };
}

export async function completeHospitalRegistration(
  { token, adminName, adminEmail, adminPassword },
  now = new Date(),
) {
  await removeExpiredPendingHospitals(now);
  const session = await getValidRegistration(token, now);
  if (await findExistingHospital(session.hospitalDetails.name)) {
    await RegistrationSession.deleteOne({ _id: session._id });
    throw new ApiError(
      409,
      'A hospital with this name is already registered',
      'HOSPITAL_ALREADY_REGISTERED',
    );
  }

  const organisation = await Organisation.create({
    ...session.toObject().hospitalDetails,
    registrationStatus: 'PENDING_ADMIN',
    registrationExpiresAt: session.expiresAt,
  });
  let administrator;
  try {
    administrator = await User.create({
      orgId: organisation._id,
      name: adminName,
      email: adminEmail.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(adminPassword, 12),
      role: 'ADMIN',
    });
    const activation = await Organisation.updateOne(
      { _id: organisation._id, registrationStatus: 'PENDING_ADMIN' },
      {
        $set: { registrationStatus: 'ACTIVE' },
        $unset: { registrationExpiresAt: 1 },
      },
    );
    if (!activation.modifiedCount)
      throw new Error('Hospital registration could not be activated');
  } catch (error) {
    if (administrator)
      await User.deleteOne({ _id: administrator._id, orgId: organisation._id });
    await Organisation.deleteOne({
      _id: organisation._id,
      registrationStatus: 'PENDING_ADMIN',
    });
    throw error;
  }

  await RegistrationSession.deleteOne({ _id: session._id });
  return { organisation, administrator };
}

export const registrationTokenHash = hashToken;
