import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import { Organisation } from '../models/organisation.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/api-error.js';

export async function login(email, password, orgId) {
  const filter = { email: email.toLowerCase(), ...(orgId ? { orgId } : {}) };
  const matches = await User.find(filter).select('+passwordHash').limit(2);
  const user = matches.length === 1 ? matches[0] : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    throw new ApiError(
      401,
      'Email or password is incorrect',
      'INVALID_CREDENTIALS',
    );
  const token = jwt.sign(
    { orgId: user.orgId.toString(), role: user.role, department: user.department ?? '' },
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      issuer: 'hems-api',
      audience: 'hems-client',
    },
  );
  const organisation = await Organisation.findById(user.orgId).select('name');
  return {
    token,
    user: {
      id: user.id,
      orgId: user.orgId,
      hospitalName: organisation?.name ?? '',
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department ?? '',
    },
  };
}
