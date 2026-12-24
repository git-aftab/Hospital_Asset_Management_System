import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/api-error.js';

export async function login(email, password) {
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash',
  );
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    throw new ApiError(
      401,
      'Email or password is incorrect',
      'INVALID_CREDENTIALS',
    );
  const token = jwt.sign(
    { orgId: user.orgId.toString(), role: user.role },
    env.JWT_SECRET,
    {
      subject: user.id,
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      issuer: 'hems-api',
      audience: 'hems-client',
    },
  );
  return {
    token,
    user: {
      id: user.id,
      orgId: user.orgId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}
