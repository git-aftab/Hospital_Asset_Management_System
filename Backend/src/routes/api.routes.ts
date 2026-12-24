import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  loginSchema,
  userSchema,
  locationSchema,
  assetSchema,
  faultSchema,
  transitionSchema,
  idSchema,
  listSchema,
} from '../validators/schemas.js';
import {
  loginController,
  logoutController,
} from '../controllers/auth.controller.js';
import {
  createUser,
  createLocation,
  createAsset,
  listAssets,
  getAsset,
  getAssetQr,
  createFault,
  listWorkOrders,
  transitionWorkOrder,
  archiveAsset,
} from '../controllers/resources.controller.js';
import { ROLES } from '../constants/roles.js';

export const apiRouter = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts; try again later',
    },
  },
});
apiRouter.post(
  '/auth/login',
  loginLimiter,
  validate(loginSchema),
  asyncHandler(loginController),
);
apiRouter.post('/auth/logout', asyncHandler(logoutController));
apiRouter.use(authenticate);
apiRouter.post(
  '/users',
  authorize(ROLES.ADMIN),
  validate(userSchema),
  asyncHandler(createUser),
);
apiRouter.post(
  '/locations',
  authorize(ROLES.ADMIN),
  validate(locationSchema),
  asyncHandler(createLocation),
);
apiRouter.post(
  '/assets',
  authorize(ROLES.ADMIN),
  validate(assetSchema),
  asyncHandler(createAsset),
);
apiRouter.get('/assets', validate(listSchema), asyncHandler(listAssets));
apiRouter.get(
  '/assets/:id/qr',
  authorize(ROLES.ADMIN),
  validate(idSchema),
  asyncHandler(getAssetQr),
);
apiRouter.get('/assets/:id', validate(idSchema), asyncHandler(getAsset));
apiRouter.patch(
  '/assets/:id/archive',
  authorize(ROLES.ADMIN),
  validate(idSchema),
  asyncHandler(archiveAsset),
);
apiRouter.post(
  '/assets/:id/faults',
  authorize(ROLES.NURSE),
  validate(faultSchema),
  asyncHandler(createFault),
);
apiRouter.get(
  '/work-orders',
  validate(listSchema),
  asyncHandler(listWorkOrders),
);
apiRouter.post(
  '/work-orders/:id/transitions',
  validate(transitionSchema),
  asyncHandler(transitionWorkOrder),
);
