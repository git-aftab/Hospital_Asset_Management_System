import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  loginSchema,
  userSchema,
  userUpdateSchema,
  locationSchema,
  assetSchema,
  assetUpdateSchema,
  faultSchema,
  transitionSchema,
  idSchema,
  scanSchema,
  evidenceSchema,
  listSchema,
  hospitalRegistrationSchema,
  registrationResumeSchema,
  registrationCompleteSchema,
  assetImportTemplateSchema,
} from '../validators/schemas.js';
import {
  loginController,
  logoutController,
  currentUserController,
  startRegistrationController,
  resumeRegistrationController,
  completeRegistrationController,
} from '../controllers/auth.controller.js';
import {
  createUser,
  listUsers,
  updateUser,
  deleteUser,
  createLocation,
  listLocations,
  createAsset,
  listAssets,
  getAsset,
  getAssetScan,
  getAssetQr,
  createFault,
  listWorkOrders,
  transitionWorkOrder,
  archiveAsset,
  updateAsset,
  listNotifications,
  recordAssetScan,
  addWorkOrderEvidence,
  downloadWorkOrderEvidence,
  importAssets,
  previewAssetImport,
  downloadAssetImportTemplate,
  exportAssets,
  getDashboardSummary,
} from '../controllers/resources.controller.js';
import { ROLES } from '../constants/roles.js';
import { nurseFaultPhotoUpload, workOrderEvidenceUpload } from '../middleware/upload.js';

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
const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many registration attempts; try again later',
    },
  },
});
apiRouter.post(
  '/auth/register/start',
  registrationLimiter,
  validate(hospitalRegistrationSchema),
  asyncHandler(startRegistrationController),
);
apiRouter.post(
  '/auth/register/resume',
  registrationLimiter,
  validate(registrationResumeSchema),
  asyncHandler(resumeRegistrationController),
);
apiRouter.post(
  '/auth/register/complete',
  registrationLimiter,
  validate(registrationCompleteSchema),
  asyncHandler(completeRegistrationController),
);
apiRouter.post(
  '/auth/login',
  loginLimiter,
  validate(loginSchema),
  asyncHandler(loginController),
);
apiRouter.post('/auth/logout', asyncHandler(logoutController));
apiRouter.use(authenticate);
apiRouter.get('/auth/me', asyncHandler(currentUserController));
apiRouter.get('/dashboard', authorize(ROLES.ADMIN, ROLES.ENGINEER), asyncHandler(getDashboardSummary));
apiRouter.get('/notifications', asyncHandler(listNotifications));
apiRouter.post(
  '/users',
  authorize(ROLES.ADMIN),
  validate(userSchema),
  asyncHandler(createUser),
);
apiRouter.get('/users', authorize(ROLES.ADMIN), asyncHandler(listUsers));
apiRouter.patch('/users/:id', authorize(ROLES.ADMIN), validate(userUpdateSchema), asyncHandler(updateUser));
apiRouter.delete('/users/:id', authorize(ROLES.ADMIN), validate(idSchema), asyncHandler(deleteUser));
apiRouter.post(
  '/locations',
  authorize(ROLES.ADMIN),
  validate(locationSchema),
  asyncHandler(createLocation),
);
apiRouter.get('/locations', asyncHandler(listLocations));
apiRouter.post(
  '/assets',
  authorize(ROLES.ADMIN),
  validate(assetSchema),
  asyncHandler(createAsset),
);
apiRouter.post(
  '/assets/import/preview',
  authorize(ROLES.ADMIN),
  workOrderEvidenceUpload.single('file'),
  asyncHandler(previewAssetImport),
);
apiRouter.post(
  '/assets/import',
  authorize(ROLES.ADMIN),
  workOrderEvidenceUpload.single('file'),
  asyncHandler(importAssets),
);
apiRouter.get(
  '/assets/import/template',
  authorize(ROLES.ADMIN),
  validate(assetImportTemplateSchema),
  asyncHandler(downloadAssetImportTemplate),
);
apiRouter.get('/assets', validate(listSchema), asyncHandler(listAssets));
apiRouter.get(
  '/assets/export.xlsx',
  authorize(ROLES.ADMIN),
  asyncHandler(exportAssets),
);
apiRouter.get(
  '/assets/:id/qr',
  authorize(ROLES.ADMIN),
  validate(idSchema),
  asyncHandler(getAssetQr),
);
apiRouter.get(
  '/assets/:id/scan',
  validate(idSchema),
  asyncHandler(getAssetScan),
);
apiRouter.post(
  '/assets/:id/scans',
  validate(scanSchema),
  asyncHandler(recordAssetScan),
);
apiRouter.get('/assets/:id', validate(idSchema), asyncHandler(getAsset));
apiRouter.patch(
  '/assets/:id',
  authorize(ROLES.ADMIN),
  validate(assetUpdateSchema),
  asyncHandler(updateAsset),
);
apiRouter.patch(
  '/assets/:id/archive',
  authorize(ROLES.ADMIN),
  validate(idSchema),
  asyncHandler(archiveAsset),
);
apiRouter.post(
  '/assets/:id/faults',
  authorize(ROLES.NURSE),
  nurseFaultPhotoUpload.single('file'),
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
apiRouter.post(
  '/work-orders/:id/evidence',
  validate(idSchema),
  workOrderEvidenceUpload.single('file'),
  asyncHandler(addWorkOrderEvidence),
);
apiRouter.get(
  '/work-orders/:id/evidence/:evidenceId',
  validate(evidenceSchema),
  asyncHandler(downloadWorkOrderEvidence),
);
