import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { User } from '../models/user.js';
import { Location } from '../models/location.js';
import { Asset } from '../models/asset.js';
import { WorkOrder } from '../models/work-order.js';
import { ApiError } from '../utils/api-error.js';
import { writeAudit } from '../services/audit.service.js';
import { Notification } from '../models/notification.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { ZodError } from 'zod';
import { assetSchema, locationSchema } from '../validators/schemas.js';

const response = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });
const uploadRoot = fileURLToPath(new URL('../../uploads/', import.meta.url));
export async function createUser(req, res) {
  const data = req.validated.body;
  if (data.role === 'NURSE' && !data.department?.trim()) throw new ApiError(400, 'Department is required for nurses', 'DEPARTMENT_REQUIRED');
  const user = await User.create({
    ...data,
    email: data.email.toLowerCase(),
    passwordHash: await bcrypt.hash(data.password, 12),
    orgId: req.user.orgId,
  });
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'USER_CREATED',
    entityType: 'user',
    entityId: user._id,
  });
  return response(
    res,
    {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department ?? '',
        orgId: user.orgId,
      },
    },
    201,
  );
}
export async function listUsers(req, res) {
  const users = await User.find({ orgId: req.user.orgId })
    .select('name email role department createdAt')
    .sort({ name: 1 });
  return response(res, { users });
}
export async function updateUser(req, res) {
  const data = req.validated.body;
  const user = await User.findOne({ _id: req.validated.params.id, orgId: req.user.orgId });
  if (!user) throw new ApiError(404, 'User not found', 'NOT_FOUND');
  const nextRole = data.role ?? user.role;
  const nextDepartment = data.department ?? user.department ?? '';
  if (nextRole === 'NURSE' && !nextDepartment.trim()) throw new ApiError(400, 'Department is required for nurses', 'DEPARTMENT_REQUIRED');
  if (data.name !== undefined) user.name = data.name;
  if (data.email !== undefined) user.email = data.email.toLowerCase();
  if (data.role !== undefined) user.role = data.role;
  user.department = nextRole === 'NURSE' ? nextDepartment : '';
  if (data.password) user.passwordHash = await bcrypt.hash(data.password, 12);
  await user.save();
  await writeAudit({ orgId: req.user.orgId, actorId: req.user.id, action: 'USER_UPDATED', entityType: 'user', entityId: user._id });
  return response(res, { user: { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department ?? '' } });
}
export async function deleteUser(req, res) {
  const userId = req.validated.params.id;
  if (userId === req.user.id) throw new ApiError(400, 'You cannot delete your own account', 'SELF_DELETE_NOT_ALLOWED');
  const user = await User.findOneAndDelete({ _id: userId, orgId: req.user.orgId });
  if (!user) throw new ApiError(404, 'User not found', 'NOT_FOUND');
  await writeAudit({ orgId: req.user.orgId, actorId: req.user.id, action: 'USER_DELETED', entityType: 'user', entityId: user._id });
  return response(res, { deleted: true, userId });
}
export async function createLocation(req, res) {
  const location = await Location.create({
    ...req.validated.body,
    floor: req.validated.body.location.toLocaleLowerCase(),
    room: '',
    orgId: req.user.orgId,
  });
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'LOCATION_CREATED',
    entityType: 'location',
    entityId: location._id,
  });
  return response(res, { location }, 201);
}
export async function listLocations(req, res) {
  const locations = await Location.find({ orgId: req.user.orgId, archivedAt: null })
    .sort({ building: 1, location: 1, floor: 1, room: 1 });
  return response(res, { locations });
}
export async function createAsset(req, res) {
  const data = req.validated.body;
  const locationInput = locationSchema.shape.body.parse({ building: data.building, department: data.department, location: data.location });
  const findLocation = () => Location.findOne({ orgId: req.user.orgId, archivedAt: null, building: { $regex: `^${locationInput.building.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }, department: { $regex: `^${locationInput.department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }, location: { $regex: `^${locationInput.location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
  let location = await findLocation();
  if (!location) location = await Location.create({ ...locationInput, floor: locationInput.location.toLocaleLowerCase(), room: '', orgId: req.user.orgId });
  const asset = await Asset.create({
    ...data,
    locationId: location._id,
    safetyState: 'SAFE',
    assetCode: data.assetCode ?? `HMS-${randomUUID()}`,
    orgId: req.user.orgId,
  });
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'ASSET_CREATED',
    entityType: 'asset',
    entityId: asset._id,
  });
  return response(res, { asset }, 201);
}

const assetImportColumns = [
  'name',
  'building',
  'department',
  'location',
  'assetCode',
  'category',
  'manufacturer',
  'model',
  'serial',
  'purchaseDate',
  'purchaseCost',
  'riskClass',
  'accessories',
  'warrantyEnd',
  'amcVendor',
  'amcStart',
  'amcEnd',
] as const;

function parseAssetImportColumns(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(400, 'Choose the columns for this asset import', 'IMPORT_COLUMNS_REQUIRED');
  }
  const columns = value.split(',').map((column) => column.trim());
  const normalized = columns.map((column) => column.toLowerCase());
  if (columns.some((column) => !column) || new Set(normalized).size !== normalized.length) {
    throw new ApiError(400, 'Import columns must be non-empty and unique', 'INVALID_IMPORT_COLUMNS');
  }
  const supported = new Map(assetImportColumns.map((column) => [column.toLowerCase(), column]));
  const canonical = normalized.map((column) => supported.get(column));
  if (canonical.some((column) => !column)) {
    const unsupported = columns.filter((column) => !supported.has(column.toLowerCase()));
    throw new ApiError(400, `Unsupported asset columns: ${unsupported.join(', ')}`, 'INVALID_IMPORT_COLUMNS');
  }
  const result = canonical.filter(
    (column): column is (typeof assetImportColumns)[number] => column !== undefined,
  );
  const requiredColumns = ['name', 'building', 'department', 'location', 'category', 'riskClass'] as const;
  const missingRequired = requiredColumns.filter((column) => !result.includes(column));
  if (missingRequired.length) {
    throw new ApiError(400, `Required import columns: ${missingRequired.join(', ')}`, 'INVALID_IMPORT_COLUMNS');
  }
  return result;
}

export async function downloadAssetImportTemplate(req, res) {
  const columns = parseAssetImportColumns(req.validated.query.columns);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Assets');
  worksheet.addRow(columns);
  worksheet.getRow(1).font = { bold: true };
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  for (let index = 1; index <= columns.length; index += 1) {
    worksheet.getColumn(index).width = Math.max(18, columns[index - 1].length + 4);
  }
  const content = await workbook.xlsx.writeBuffer();
  return res
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .set('Content-Disposition', 'attachment; filename="hems-assets-template.xlsx"')
    .set('Cache-Control', 'private, no-store')
    .send(Buffer.from(content));
}

export async function importAssets(req, res) {
  const file = req.file;
  if (!file) throw new ApiError(400, 'An XLSX workbook is required', 'IMPORT_FILE_REQUIRED');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file.buffer as any);
  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount < 1) throw new ApiError(400, 'The workbook has no asset rows', 'EMPTY_IMPORT');
  const headers = new Map<string, number>();
  const actualColumns: string[] = [];
  worksheet.getRow(1).eachCell((cell, column) => {
    const header = String(cell.value ?? '').trim();
    if (!header) return;
    const normalizedHeader = header.toLowerCase();
    if (headers.has(normalizedHeader)) {
      throw new ApiError(400, `Workbook has a duplicate column: ${header}`, 'INVALID_IMPORT_HEADERS');
    }
    headers.set(normalizedHeader, column);
    actualColumns.push(header);
  });
  const selectedColumns = req.body?.columns
    ? parseAssetImportColumns(req.body.columns)
    : parseAssetImportColumns(actualColumns.join(','));
  const actualNormalized = actualColumns.map((column) => column.toLowerCase());
  const selectedNormalized = selectedColumns.map((column) => column.toLowerCase());
  const missingColumns = selectedColumns.filter((column) => !actualNormalized.includes(column.toLowerCase()));
  const unexpectedColumns = actualColumns.filter((column) => !selectedNormalized.includes(column.toLowerCase()));
  if (missingColumns.length || unexpectedColumns.length) {
    const details = [
      missingColumns.length ? `missing: ${missingColumns.join(', ')}` : '',
      unexpectedColumns.length ? `not selected: ${unexpectedColumns.join(', ')}` : '',
    ].filter(Boolean).join('; ');
    throw new ApiError(400, `Workbook columns do not match your selected template (${details})`, 'INVALID_IMPORT_HEADERS');
  }
  if (worksheet.rowCount > 1001) throw new ApiError(400, 'A workbook can contain at most 1,000 assets', 'IMPORT_LIMIT_EXCEEDED');

  const errors: Array<{ row: number; message: string }> = [];
  let created = 0;
  const textAt = (row: ExcelJS.Row, header: string) => {
    const value = row.getCell(headers.get(header)!).value;
    if (value instanceof Date || typeof value === 'string' || typeof value === 'number') return value;
    if (value && typeof value === 'object' && 'text' in value) return String(value.text);
    if (value && typeof value === 'object' && 'result' in value) return String(value.result ?? '');
    return '';
  };
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (row.cellCount === 0) continue;
    try {
      const raw: Record<string, unknown> = {};
      for (const key of selectedColumns) {
        if (key === 'building' || key === 'department' || key === 'location') continue;
        const value = textAt(row, key.toLowerCase());
        if (value !== '') raw[key] = value;
      }
      const data = assetSchema.shape.body.omit({ building: true, department: true, location: true }).parse(raw);
      const locationData = locationSchema.shape.body.parse({
        building: textAt(row, 'building'),
        department: textAt(row, 'department'),
        location: textAt(row, 'location'),
      });
      const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const buildingPattern = new RegExp(`^${escapeRegExp(locationData.building)}$`, 'i');
      const departmentPattern = new RegExp(`^${escapeRegExp(locationData.department)}$`, 'i');
      const findBuildingLocations = () => Location.find({ orgId: req.user.orgId, building: buildingPattern, department: departmentPattern })
        .select('_id building location floor room');
      const normalizedLocation = locationData.location.trim().toLocaleLowerCase();
      const locationMatches = (candidate: { location?: string; floor?: string; room?: string }) => {
        const possibleLabels = [
          candidate.location,
          [candidate.floor, candidate.room].filter(Boolean).join(' - '),
          candidate.room ? `${candidate.floor} - Room ${candidate.room}` : '',
          candidate.room ? `${candidate.floor} Floor - Room ${candidate.room}` : '',
        ];
        return possibleLabels.some((label) => label?.trim().toLocaleLowerCase() === normalizedLocation);
      };
      let location = (await findBuildingLocations()).find(locationMatches) ?? null;
      if (!location) {
        try {
          location = await Location.create({
            ...locationData,
            floor: locationData.location.toLocaleLowerCase(),
            room: '',
            orgId: req.user.orgId,
          });
        } catch (locationError) {
          if ((locationError as { code?: number }).code !== 11000) throw locationError;
          location = (await findBuildingLocations()).find(locationMatches) ?? null;
          if (!location) throw locationError;
        }
      }
      if (!location) throw new Error('Could not find or create the hospital location');
      const asset = await Asset.create({
        ...data,
        locationId: location._id,
        assetCode: data.assetCode ?? `HMS-${randomUUID()}`,
        orgId: req.user.orgId,
      });
      await writeAudit({ orgId: req.user.orgId, actorId: req.user.id, action: 'ASSET_IMPORTED', entityType: 'asset', entityId: asset._id });
      created += 1;
    } catch (error) {
      const message = error instanceof ZodError
        ? error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
        : error instanceof Error ? error.message : 'Invalid row';
      errors.push({ row: rowNumber, message });
    }
  }
  return response(res, { created, errors, totalRows: Math.max(0, worksheet.rowCount - 1) }, errors.length && !created ? 400 : 200);
}
export async function previewAssetImport(req, res) {
  const file = req.file;
  if (!file) throw new ApiError(400, 'An XLSX workbook is required', 'IMPORT_FILE_REQUIRED');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file.buffer as any);
  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount < 1) throw new ApiError(400, 'The workbook has no asset rows', 'EMPTY_IMPORT');
  const headers = new Set<string>();
  worksheet.getRow(1).eachCell((cell) => {
    const header = String(cell.value ?? '').trim().toLowerCase();
    if (header) headers.add(header);
  });
  const required = ['name', 'building', 'department', 'location', 'category', 'riskclass'];
  const missing = required.filter((header) => !headers.has(header));
  if (missing.length) throw new ApiError(400, `Workbook is missing required columns: ${missing.join(', ')}`, 'INVALID_IMPORT_HEADERS');
  let count = 0;
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    let hasValue = false;
    row.eachCell((cell) => {
      if (cell.value !== null && cell.value !== undefined && String(cell.value).trim() !== '') hasValue = true;
    });
    if (hasValue) count += 1;
  }
  if (count > 1000) throw new ApiError(400, 'A workbook can contain at most 1,000 assets', 'IMPORT_LIMIT_EXCEEDED');
  return response(res, { count });
}
export async function exportAssets(req, res) {
  const assets = await Asset.find({ orgId: req.user.orgId, archivedAt: null })
    .populate('locationId', 'building department location floor room')
    .sort({ assetCode: 1 })
    .limit(50_000);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Assets');
  worksheet.columns = [
    { header: 'assetCode', key: 'assetCode', width: 22 },
    { header: 'name', key: 'name', width: 32 },
    { header: 'building', key: 'building', width: 24 },
    { header: 'department', key: 'department', width: 24 },
    { header: 'location', key: 'location', width: 32 },
    { header: 'category', key: 'category', width: 22 },
    { header: 'manufacturer', key: 'manufacturer', width: 24 },
    { header: 'model', key: 'model', width: 24 },
    { header: 'serial', key: 'serial', width: 24 },
    { header: 'purchaseDate', key: 'purchaseDate', width: 18 },
    { header: 'purchaseCost', key: 'purchaseCost', width: 18 },
    { header: 'riskClass', key: 'riskClass', width: 18 },
    { header: 'accessories', key: 'accessories', width: 36 },
    { header: 'warrantyEnd', key: 'warrantyEnd', width: 18 },
    { header: 'amcVendor', key: 'amcVendor', width: 24 },
    { header: 'amcStart', key: 'amcStart', width: 18 },
    { header: 'amcEnd', key: 'amcEnd', width: 18 },
  ];
  for (const asset of assets) {
    const location = asset.locationId as any;
    worksheet.addRow({
      assetCode: asset.assetCode,
      name: asset.name,
      building: location?.building ?? '',
      department: location?.department ?? '',
      location: location?.location ?? [location?.floor, location?.room ? `Room ${location.room}` : ''].filter(Boolean).join(' - '),
      category: asset.category,
      manufacturer: asset.manufacturer,
      model: asset.model,
      serial: asset.serial,
      purchaseDate: asset.purchaseDate,
      purchaseCost: asset.purchaseCost,
      riskClass: asset.riskClass,
      accessories: asset.accessories,
      warrantyEnd: asset.warrantyEnd,
      amcVendor: asset.amcVendor,
      amcStart: asset.amcStart,
      amcEnd: asset.amcEnd,
    });
  }
  const content = await workbook.xlsx.writeBuffer();
  return res
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .set('Content-Disposition', 'attachment; filename="hems-assets.xlsx"')
    .set('Cache-Control', 'private, no-store')
    .send(Buffer.from(content));
}
export async function listAssets(req, res) {
  const { q, status, locationId, page, limit } = req.validated.query;
  const filter: Record<string, any> = { orgId: req.user.orgId, archivedAt: null };
  if (req.user.role === 'NURSE') {
    const department = req.user.department?.trim();
    if (!department) throw new ApiError(403, 'Your account has no department assigned', 'DEPARTMENT_REQUIRED');
    const escapedDepartment = department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const locations = await Location.find({
      orgId: req.user.orgId,
      department: { $regex: `^\\s*${escapedDepartment}\\s*$`, $options: 'i' },
      archivedAt: null,
    }).select('_id');
    filter.locationId = { $in: locations.map((location) => location._id) };
  }
  if (status) filter.status = status;
  if (locationId) filter.locationId = locationId;
  if (q)
    filter.$or = ['name', 'assetCode', 'category', 'manufacturer', 'model', 'serial'].map((field) => ({
      [field]: {
        $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: 'i',
      },
    }));
  const [assets, total] = await Promise.all([
    Asset.find(filter)
      .populate('locationId', 'building department location floor room')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Asset.countDocuments(filter),
  ]);
  return response(res, { assets, pagination: { page, limit, total } });
}

export async function getDashboardSummary(req, res) {
  const orgId = req.user.orgId;
  const now = new Date();
  if (req.user.role === 'ENGINEER') {
    const assignedFilter = { orgId, assignedTo: req.user.id };
    const activeFilter = { ...assignedFilter, status: { $ne: 'CLOSED' } };
    const [assigned, acknowledged, inProgress, overdue, waitingVerification, workOrders] = await Promise.all([
      WorkOrder.countDocuments({ ...assignedFilter, status: 'ASSIGNED' }),
      WorkOrder.countDocuments({ ...assignedFilter, status: 'ACKNOWLEDGED' }),
      WorkOrder.countDocuments({ ...assignedFilter, status: 'IN_PROGRESS' }),
      WorkOrder.countDocuments({ ...activeFilter, slaDueAt: { $lt: now } }),
      WorkOrder.countDocuments({ ...assignedFilter, status: 'REPAIR_COMPLETE' }),
      WorkOrder.find(assignedFilter)
        .populate('assetId', 'assetCode name')
        .populate('reportedBy', 'name')
        .sort({ reportedAt: -1 })
        .limit(8),
    ]);
    return response(res, {
      role: 'ENGINEER',
      metrics: { assigned, acknowledged, inProgress, overdue, waitingVerification },
      workOrders,
    });
  }

  const activeOrders = { orgId, status: { $ne: 'CLOSED' } };
  const [totalAssets, availableAssets, maintenanceAssets, unsafeAssets, openWorkOrders, overdueWorkOrders, awaitingVerification, teamMembers, assets, workOrders] = await Promise.all([
    Asset.countDocuments({ orgId, archivedAt: null }),
    Asset.countDocuments({ orgId, archivedAt: null, status: 'ACTIVE', safetyState: 'SAFE' }),
    Asset.countDocuments({ orgId, archivedAt: null, status: 'MAINTENANCE' }),
    Asset.countDocuments({ orgId, archivedAt: null, safetyState: { $ne: 'SAFE' } }),
    WorkOrder.countDocuments(activeOrders),
    WorkOrder.countDocuments({ ...activeOrders, slaDueAt: { $lt: now } }),
    WorkOrder.countDocuments({ orgId, status: 'REPAIR_COMPLETE' }),
    User.countDocuments({ orgId }),
    Asset.find({ orgId, archivedAt: null })
      .populate('locationId', 'building location floor room')
      .sort({ createdAt: -1 })
      .limit(6),
    WorkOrder.find(activeOrders)
      .populate('assetId', 'assetCode name')
      .populate('assignedTo', 'name')
      .sort({ reportedAt: -1 })
      .limit(6),
  ]);
  return response(res, {
    role: 'ADMIN',
    metrics: {
      totalAssets,
      availableAssets,
      maintenanceAssets,
      unsafeAssets,
      openWorkOrders,
      overdueWorkOrders,
      awaitingVerification,
      teamMembers,
    },
    assets,
    workOrders,
  });
}

export async function getAssetScan(req, res) {
  const asset = await Asset.findOne({ _id: req.validated.params.id, orgId: req.user.orgId, archivedAt: null })
    .populate('locationId', 'building department location floor room');
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  const populatedLocation = asset.locationId as any;
  if (req.user.role === 'NURSE' && (!req.user.department || populatedLocation?.department?.toLocaleLowerCase() !== req.user.department.toLocaleLowerCase())) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  const openWorkOrders = await WorkOrder.find({ orgId: req.user.orgId, assetId: asset._id, status: { $ne: 'CLOSED' } })
    .select('fault urgency status reportedAt slaDueAt assignedTo');
  const safetyOverdue = Boolean(
    asset.nextMaintenanceAt &&
      asset.nextMaintenanceAt < new Date() &&
      ['LIFE_SUPPORT', 'HIGH'].includes(asset.riskClass),
  );
  const doNotUse =
    asset.safetyState !== 'SAFE' ||
    ['MAINTENANCE', 'RETIRED'].includes(asset.status) ||
    safetyOverdue;
  return response(res, { asset, safety: { doNotUse, message: doNotUse ? 'Do not use this equipment. Contact Biomedical Engineering.' : 'Safe to use' }, openWorkOrders });
}
export async function recordAssetScan(req, res) {
  const asset = await Asset.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
    archivedAt: null,
  }).select('_id');
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'ASSET_SCANNED',
    entityType: 'asset',
    entityId: asset._id,
    metadata: { scannedAt: req.validated.body.scannedAt ?? new Date() },
  });
  return response(res, { recorded: true }, 201);
}
export async function getAsset(req, res) {
  const asset = await Asset.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
    archivedAt: null,
  }).populate('locationId', 'building location floor room');
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  return response(res, { asset });
}
export async function updateAsset(req, res) {
  const asset = await Asset.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
    archivedAt: null,
  });
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  const data = req.validated.body;
  if (data.locationId) {
    const location = await Location.findOne({ _id: data.locationId, orgId: req.user.orgId, archivedAt: null });
    if (!location) throw new ApiError(404, 'Location not found', 'NOT_FOUND');
  }
  const before = asset.toObject();
  Object.assign(asset, data);
  await asset.save();
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'ASSET_UPDATED',
    entityType: 'asset',
    entityId: asset._id,
    metadata: { before, after: asset.toObject() },
  });
  return response(res, { asset });
}
export async function getAssetQr(req, res) {
  const asset = await Asset.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
    archivedAt: null,
  }).select('_id');
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  const png = await QRCode.toBuffer(`hems:asset:${asset.id}`, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 512,
  });
  res.type('png').set('Cache-Control', 'private, no-store').send(png);
}
export async function createFault(req, res) {
  const asset = await Asset.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
    archivedAt: null,
  });
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  if (req.user.role === 'NURSE') {
    const location = await Location.findOne({ _id: asset.locationId, orgId: req.user.orgId, department: { $regex: `^${(req.user.department ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } }).select('_id');
    if (!location) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  }
  const slaHours = asset.riskClass === 'LIFE_SUPPORT' ? 1 : asset.riskClass === 'HIGH' ? 4 : asset.riskClass === 'MEDIUM' ? 8 : 24;
  const urgencyHours = { LOW: 24, NORMAL: 8, HIGH: 4, URGENT: 1 };
  const slaDueAt = new Date(Date.now() + Math.min(slaHours, urgencyHours[req.validated.body.urgency]) * 60 * 60 * 1000);
  const workOrder = await WorkOrder.create({
    ...req.validated.body,
    priority: req.validated.body.urgency,
    slaDueAt,
    assetId: asset._id,
    orgId: req.user.orgId,
    reportedBy: req.user.id,
  });
  if (req.file) {
    workOrder.attachments.push(await persistWorkOrderFile(req.file, req.user.orgId, workOrder.id, req.user.id));
    await workOrder.save();
  }
  asset.status = 'MAINTENANCE';
  asset.safetyState = 'QUARANTINED';
  await asset.save();
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'WORK_ORDER_REPORTED',
    entityType: 'workOrder',
    entityId: workOrder._id,
  });
  return response(res, { workOrder }, 201);
}
export async function listWorkOrders(req, res) {
  const filter: Record<string, any> = { orgId: req.user.orgId };
  if (req.user.role === 'ENGINEER') filter.assignedTo = req.user.id;
  if (req.user.role === 'NURSE') {
    const department = req.user.department?.trim();
    if (!department) throw new ApiError(403, 'Your account has no department assigned', 'DEPARTMENT_REQUIRED');
    const escapedDepartment = department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const locations = await Location.find({
      orgId: req.user.orgId,
      department: { $regex: `^\\s*${escapedDepartment}\\s*$`, $options: 'i' },
      archivedAt: null,
    }).select('_id');
    const assets = await Asset.find({ orgId: req.user.orgId, archivedAt: null, locationId: { $in: locations.map((location) => location._id) } }).select('_id');
    filter.assetId = { $in: assets.map((asset) => asset._id) };
  }
  if (req.validated.query.status) filter.status = req.validated.query.status;
  const workOrders = await WorkOrder.find(filter)
    .populate('assetId', 'assetCode name')
    .populate('reportedBy', 'name')
    .populate('assignedTo', 'name')
    .sort({ reportedAt: -1 })
    .limit(req.validated.query.limit)
    .skip((req.validated.query.page - 1) * req.validated.query.limit);
  return response(res, { workOrders });
}
export async function addWorkOrderEvidence(req, res) {
  const file = req.file;
  if (!file) throw new ApiError(400, 'Evidence file is required', 'EVIDENCE_REQUIRED');
  const order = await WorkOrder.findOne({ _id: req.validated.params.id, orgId: req.user.orgId });
  if (!order) throw new ApiError(404, 'Work order not found', 'NOT_FOUND');
  const isAssignedEngineer = req.user.role === 'ENGINEER' && order.assignedTo?.toString() === req.user.id;
  if (!isAssignedEngineer)
    throw new ApiError(403, 'Only the assigned engineer can upload service evidence', 'FORBIDDEN');
  if (order.status === 'CLOSED') throw new ApiError(409, 'Evidence cannot be added after closure', 'WORK_ORDER_CLOSED');
  const evidence = await persistWorkOrderFile(file, req.user.orgId, order.id, req.user.id);
  order.attachments.push(evidence);
  await order.save();
  await writeAudit({ orgId: req.user.orgId, actorId: req.user.id, action: 'WORK_ORDER_EVIDENCE_ADDED', entityType: 'workOrder', entityId: order._id, metadata: { fileName: evidence.fileName, contentType: evidence.contentType } });
  return response(res, { workOrder: order }, 201);
}

async function persistWorkOrderFile(file, orgId, orderId, userId) {
  const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'evidence';
  const fileName = `${randomUUID()}-${safeName}`;
  const directory = path.join(uploadRoot, orgId.toString(), orderId.toString());
  await mkdir(directory, { recursive: true });
  const absolutePath = path.join(directory, fileName);
  await writeFile(absolutePath, file.buffer, { flag: 'wx' });
  const storagePath = path.relative(uploadRoot, absolutePath).split(path.sep).join('/');
  return { fileName: safeName, contentType: file.mimetype, storagePath, uploadedBy: userId };
}
export async function downloadWorkOrderEvidence(req, res) {
  const order = await WorkOrder.findOne({ _id: req.validated.params.id, orgId: req.user.orgId });
  if (!order) throw new ApiError(404, 'Work order not found', 'NOT_FOUND');
  const attachment = order.attachments.find((item) => item.id === req.validated.params.evidenceId);
  if (!attachment) throw new ApiError(404, 'Evidence not found', 'NOT_FOUND');
  const absolutePath = path.resolve(uploadRoot, attachment.storagePath);
  if (!absolutePath.startsWith(`${path.resolve(uploadRoot)}${path.sep}`))
    throw new ApiError(404, 'Evidence not found', 'NOT_FOUND');
  const contents = await readFile(absolutePath);
  return res
    .type(attachment.contentType)
    .set('Content-Disposition', `attachment; filename="${attachment.fileName}"`)
    .set('Cache-Control', 'private, no-store')
    .send(contents);
}
export async function transitionWorkOrder(req, res) {
  const { action, assignedTo, diagnosis, safetyCheck } = req.validated.body;
  const order = await WorkOrder.findOne({
    _id: req.validated.params.id,
    orgId: req.user.orgId,
  });
  if (!order) throw new ApiError(404, 'Work order not found', 'NOT_FOUND');
  const allowed = {
    assign: req.user.role === 'ADMIN' && order.status === 'OPEN',
    acknowledge: req.user.role === 'ENGINEER' && order.assignedTo?.toString() === req.user.id && order.status === 'ASSIGNED',
    start: req.user.role === 'ENGINEER' && order.assignedTo?.toString() === req.user.id && ['ASSIGNED', 'ACKNOWLEDGED'].includes(order.status),
    complete: req.user.role === 'ENGINEER' && order.assignedTo?.toString() === req.user.id && order.status === 'IN_PROGRESS',
    verify: (req.user.role === 'NURSE' || req.user.role === 'ADMIN') && order.reportedBy.toString() === req.user.id && order.status === 'REPAIR_COMPLETE',
  }[action];
  if (!allowed)
    throw new ApiError(409, 'Transition is not permitted for this work order', 'INVALID_TRANSITION');
  if (action === 'assign') {
    if (!assignedTo || !(await User.exists({ _id: assignedTo, orgId: req.user.orgId, role: 'ENGINEER' })))
      throw new ApiError(400, 'A valid engineer in this organisation is required', 'INVALID_ASSIGNEE');
    order.assignedTo = assignedTo;
    order.status = 'ASSIGNED';
  } else if (action === 'acknowledge') {
    order.acknowledgedAt = new Date();
    order.status = 'ACKNOWLEDGED';
  } else if (action === 'start') {
    order.startedAt = new Date();
    order.status = 'IN_PROGRESS';
  } else if (action === 'complete') {
    if (safetyCheck !== true || !diagnosis?.trim())
      throw new ApiError(400, 'Diagnosis and a passing safety check are required', 'SAFETY_CHECK_REQUIRED');
    order.status = 'REPAIR_COMPLETE';
    order.diagnosis = diagnosis;
    order.safetyCheck = true;
    order.safetyNotes = req.validated.body.safetyNotes ?? '';
    order.partsUsed = req.validated.body.partsUsed ?? [];
    order.labourMinutes = req.validated.body.labourMinutes ?? 0;
    order.repairCompletedAt = new Date();
  } else {
    order.status = 'CLOSED';
    order.closedAt = new Date();
    order.verifiedAt = order.closedAt;
    order.downtimeMinutes = Math.max(0, Math.round((order.closedAt.getTime() - order.reportedAt.getTime()) / 60000));
    await Asset.updateOne({ _id: order.assetId, orgId: req.user.orgId }, { $set: { status: 'ACTIVE', safetyState: 'SAFE' } });
  }
  await order.save();
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: `WORK_ORDER_${action.toUpperCase()}`,
    entityType: 'workOrder',
    entityId: order._id,
  });
  return response(res, { workOrder: order });
}
export async function listNotifications(req, res) {
  const notifications = await Notification.find({ orgId: req.user.orgId, userId: req.user.id })
    .sort({ createdAt: -1 }).limit(100);
  return response(res, { notifications });
}
export async function archiveAsset(req, res) {
  const asset = await Asset.findOneAndUpdate(
    { _id: req.validated.params.id, orgId: req.user.orgId, archivedAt: null },
    { $set: { archivedAt: new Date() } },
    { new: true },
  );
  if (!asset) throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
  await writeAudit({
    orgId: req.user.orgId,
    actorId: req.user.id,
    action: 'ASSET_ARCHIVED',
    entityType: 'asset',
    entityId: asset._id,
  });
  return response(res, { asset });
}
