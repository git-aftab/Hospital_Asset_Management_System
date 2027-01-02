import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/api-error.js';
import { asyncHandler } from '../utils/async-handler.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.hems_token;
  if (!token)
    throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      issuer: 'hems-api',
      audience: 'hems-client',
    });
    req.user = {
      id: payload.sub as string,
      orgId: (payload as jwt.JwtPayload & { orgId: string }).orgId,
      role: (payload as jwt.JwtPayload & { role: string }).role,
      department: (payload as jwt.JwtPayload & { department?: string }).department ?? '',
    };
  } catch {
    throw new ApiError(401, 'Invalid or expired session', 'UNAUTHENTICATED');
  }
  next();
});

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role))
      return next(new ApiError(403, 'Insufficient permissions', 'FORBIDDEN'));
    next();
  };
}
