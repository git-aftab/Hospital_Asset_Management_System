import { login } from '../services/auth.service.js';
import { env } from '../config/env.js';
import { User } from '../models/user.js';
import { Organisation } from '../models/organisation.js';
import { ApiError } from '../utils/api-error.js';
const cookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
};
export async function loginController(req, res) {
    const result = await login(req.validated.body.email, req.validated.body.password, req.validated.body.orgId);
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
    const user = await User.findOne({ _id: req.user.id, orgId: req.user.orgId }).select('name role orgId');
    if (!user)
        throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
    const organisation = await Organisation.findById(user.orgId).select('name');
    if (!organisation)
        throw new ApiError(404, 'Organisation not found', 'NOT_FOUND');
    res.json({
        success: true,
        data: {
            user: {
                id: user.id,
                name: user.name,
                hospitalName: organisation.name,
                role: user.role,
                orgId: user.orgId.toString(),
            },
        },
    });
}
