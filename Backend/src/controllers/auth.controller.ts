import { login } from '../services/auth.service.js';
import { env } from '../config/env.js';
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
