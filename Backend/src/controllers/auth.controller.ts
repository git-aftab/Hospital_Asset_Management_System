import { login } from '../services/auth.service.js';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.js';
import { Organisation } from '../models/organisation.js';
import { ApiError } from '../utils/api-error.js';
import {
  completeHospitalRegistration,
  resumeHospitalRegistration,
  startHospitalRegistration,
} from '../services/registration.service.js';
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
  maxAge: 8 * 60 * 60 * 1000,
};
export async function loginController(req, res) {
  const result = await login(
    req.validated.body.email,
    req.validated.body.password,
    req.validated.body.orgId,
  );
  res
    .cookie('hems_token', result.token, cookieOptions)
    .json({ success: true, data: { user: result.user } });
}
export function logoutController(req, res) {
  res
    .clearCookie('hems_token', { ...cookieOptions, maxAge: undefined })
    .json({ success: true, data: { loggedOut: true } });
}

export async function currentUserController(req, res) {
  const user = await User.findOne({
    _id: req.user.id,
    orgId: req.user.orgId,
  }).select('name role orgId department');
  if (!user)
    throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
  const organisation = await Organisation.findById(user.orgId).select('name');
  if (!organisation)
    throw new ApiError(404, 'Organisation not found', 'NOT_FOUND');
  const refreshedToken = jwt.sign(
    { orgId: user.orgId.toString(), role: user.role, department: user.department ?? '' },
    env.JWT_SECRET,
    { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'], issuer: 'hems-api', audience: 'hems-client' },
  );
  res.cookie('hems_token', refreshedToken, cookieOptions).json({
    success: true,
    data: {
      user: {
        id: user.id,
        name: user.name,
        hospitalName: organisation.name,
        role: user.role,
        department: user.department ?? '',
        orgId: user.orgId.toString(),
      },
    },
  });
}

export async function startRegistrationController(req, res) {
  const result = await startHospitalRegistration(req.validated.body);
  res.status(201).json({
    success: true,
    data: { token: result.token, expiresAt: result.expiresAt },
  });
}

export async function resumeRegistrationController(req, res) {
  const result = await resumeHospitalRegistration(req.validated.body.token);
  res.json({ success: true, data: result });
}

export async function completeRegistrationController(req, res) {
  const { token, adminName, adminEmail, adminPassword } = req.validated.body;
  const result = await completeHospitalRegistration({
    token,
    adminName,
    adminEmail,
    adminPassword,
  });
  const authenticated = await login(
    adminEmail,
    adminPassword,
    result.organisation.id,
  );
  res
    .cookie('hems_token', authenticated.token, cookieOptions)
    .status(201)
    .json({ success: true, data: { user: authenticated.user } });
}
