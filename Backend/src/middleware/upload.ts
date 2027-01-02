import multer from 'multer';
import { ApiError } from '../utils/api-error.js';

const acceptedTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const workOrderEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!acceptedTypes.has(file.mimetype)) {
      callback(new ApiError(400, 'File must be a JPEG, PNG, WebP, PDF, or XLSX file', 'INVALID_EVIDENCE_TYPE'));
      return;
    }
    callback(null, true);
  },
});

export const nurseFaultPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!new Set(['image/jpeg', 'image/png', 'image/webp']).has(file.mimetype)) {
      callback(new ApiError(400, 'Fault photos must be JPEG, PNG, or WebP images', 'INVALID_FAULT_PHOTO_TYPE'));
      return;
    }
    callback(null, true);
  },
});
