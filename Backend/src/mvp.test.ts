import request from 'supertest';
import jwt from 'jsonwebtoken';
import { unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { app } from './app.js';
import { env } from './config/env.js';
import { Asset } from './models/asset.js';
import { WorkOrder } from './models/work-order.js';
import { AuditLog } from './models/audit-log.js';
import { Notification } from './models/notification.js';
import { User } from './models/user.js';
import { processSlaEscalations } from './jobs/sla-escalation.js';
import ExcelJS from 'exceljs';
import { Location } from './models/location.js';

const organisationA = '64b000000000000000000001';
const organisationB = '64b000000000000000000002';
const nurseId = '64b000000000000000000011';
const engineerId = '64b000000000000000000012';
const assetId = '64b000000000000000000021';
const workOrderId = '64b000000000000000000031';
const restore: Array<() => void> = [];

function replaceMethod(target: Record<string, any>, key: string, implementation: (...args: any[]) => any) {
  const original = target[key];
  target[key] = implementation;
  restore.push(() => { target[key] = original; });
}
function restoreMethods() {
  for (const restoreMethod of restore.splice(0)) restoreMethod();
}
function cookieFor(id: string, orgId: string, role: string, department = '') {
  const token = jwt.sign({ orgId, role, department }, env.JWT_SECRET, {
    subject: id,
    issuer: 'hems-api',
    audience: 'hems-client',
  });
  return `hems_token=${token}`;
}

describe('QR and breakdown MVP', () => {
  afterEach(restoreMethods);

  it('scopes scan lookup to the authenticated organisation', async () => {
    let scanFilter: Record<string, unknown> | undefined;
    replaceMethod(Asset as any, 'findOne', (filter) => {
      scanFilter = filter;
      return { populate: async () => null };
    });
    const response = await request(app)
      .get(`/v1/assets/${assetId}/scan`)
      .set('Cookie', cookieFor(nurseId, organisationB, 'NURSE'))
      .expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(scanFilter).toEqual(expect.objectContaining({ orgId: organisationB }));
  });

  it('reports unsafe equipment and its active ticket to a QR scan', async () => {
    const asset = { _id: assetId, id: assetId, status: 'MAINTENANCE', safetyState: 'QUARANTINED', locationId: { department: 'Biochemistry' } };
    replaceMethod(Asset as any, 'findOne', () => ({ populate: async () => asset }));
    replaceMethod(WorkOrder as any, 'find', () => ({ select: async () => [{ _id: workOrderId }] }));

    const response = await request(app)
      .get(`/v1/assets/${assetId}/scan`)
      .set('Cookie', cookieFor(nurseId, organisationA, 'NURSE', 'Biochemistry'))
      .expect(200);
    expect(response.body.data.safety).toEqual({
      doNotUse: true,
      message: 'Do not use this equipment. Contact Biomedical Engineering.',
    });
    expect(response.body.data.openWorkOrders).toHaveLength(1);
  });

  it('restricts asset edits to administrators and scopes edits to their organisation', async () => {
    let assetFilter: any;
    let auditEntry: any;
    const asset: any = {
      _id: assetId,
      name: 'Old pump name',
      toObject: () => ({ _id: assetId, name: asset.name }),
      save: async function () { return this; },
    };
    replaceMethod(Asset as any, 'findOne', async (filter) => { assetFilter = filter; return asset; });
    replaceMethod(AuditLog as any, 'create', async ([entry]) => { auditEntry = entry; return [entry]; });

    await request(app)
      .patch(`/v1/assets/${assetId}`)
      .set('Cookie', cookieFor(nurseId, organisationA, 'NURSE'))
      .send({ name: 'Updated pump name' })
      .expect(403);
    expect(assetFilter).toBeUndefined();

    await request(app)
      .patch(`/v1/assets/${assetId}`)
      .set('Cookie', cookieFor(nurseId, organisationB, 'ADMIN'))
      .send({ name: 'Updated pump name' })
      .expect(200);
    expect(assetFilter).toEqual(expect.objectContaining({ orgId: organisationB }));
    expect(asset.name).toBe('Updated pump name');
    expect(auditEntry.action).toBe('ASSET_UPDATED');
  });

  it('does not transition a work order outside the authenticated organisation', async () => {
    let orderFilter: any;
    replaceMethod(WorkOrder as any, 'findOne', async (filter) => { orderFilter = filter; return null; });
    await request(app)
      .post(`/v1/work-orders/${workOrderId}/transitions`)
      .set('Cookie', cookieFor(nurseId, organisationB, 'NURSE'))
      .send({ action: 'verify' })
      .expect(404);
    expect(orderFilter).toEqual(expect.objectContaining({ orgId: organisationB }));
  });

  it('creates a tenant-scoped repair ticket and quarantines the reported asset', async () => {
    const asset = { _id: assetId, riskClass: 'LIFE_SUPPORT', status: 'ACTIVE', safetyState: 'SAFE', save: async () => undefined };
    let workOrderData: Record<string, any> | undefined;
    replaceMethod(Asset as any, 'findOne', async () => asset);
    replaceMethod(Location as any, 'findOne', () => ({ select: async () => ({ _id: '64b000000000000000000041' }) }));
    replaceMethod(WorkOrder as any, 'create', async (data) => { workOrderData = data; return { _id: workOrderId }; });
    replaceMethod(AuditLog as any, 'create', async () => [{ _id: 'audit-1' }]);

    await request(app)
      .post(`/v1/assets/${assetId}/faults`)
      .set('Cookie', cookieFor(nurseId, organisationA, 'NURSE', 'Biochemistry'))
      .send({ fault: 'Unusual alarm', urgency: 'NORMAL' })
      .expect(201);
    expect(asset.status).toBe('MAINTENANCE');
    expect(asset.safetyState).toBe('QUARANTINED');
    expect(workOrderData).toEqual(expect.objectContaining({ orgId: organisationA, assetId, reportedBy: nurseId }));
    expect(workOrderData?.slaDueAt).toBeInstanceOf(Date);
    expect((workOrderData?.slaDueAt as Date).getTime() - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('imports valid asset rows and returns row-level errors for invalid workbook rows', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Assets');
    sheet.addRow(['name', 'building', 'department', 'location', 'assetCode', 'category', 'riskClass']);
    sheet.addRow(['Infusion pump', 'Main', 'Biochemistry', 'ICU', 'PUMP-01', 'Monitoring', 'LIFE_SUPPORT']);
    sheet.addRow(['Missing location', 'Main', 'Biochemistry', '', 'PUMP-02', 'Monitoring', 'HIGH']);
    const file = Buffer.from(await workbook.xlsx.writeBuffer());
    const created: any[] = [];
    const locationId = '64b000000000000000000042';
    let savedLocation: any;
    replaceMethod(Location as any, 'find', () => ({ select: async () => savedLocation ? [savedLocation] : [] }));
    replaceMethod(Location as any, 'create', async (data) => {
      savedLocation = { ...data, _id: locationId };
      return savedLocation;
    });
    replaceMethod(Asset as any, 'create', async (data) => { created.push(data); return { _id: assetId }; });
    replaceMethod(AuditLog as any, 'create', async () => [{ _id: 'audit-1' }]);

    const response = await request(app)
      .post('/v1/assets/import')
      .set('Cookie', cookieFor('64b000000000000000000010', organisationA, 'ADMIN'))
      .attach('file', file, {
        filename: 'assets.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(200);
    expect(response.body.data.created).toBe(1);
    expect(response.body.data.totalRows).toBe(2);
    expect(response.body.data.errors).toHaveLength(1);
    expect(created[0]).toEqual(expect.objectContaining({ orgId: organisationA, assetCode: 'PUMP-01', riskClass: 'LIFE_SUPPORT' }));
    expect(created[0].locationId).toBe(locationId);
    expect(savedLocation).toEqual(expect.objectContaining({ orgId: organisationA, building: 'Main', department: 'Biochemistry', location: 'ICU', floor: 'icu', room: '' }));
  });

  it('requires a passing safety check before repair completion', async () => {
    let saved = false;
    const order = {
      _id: workOrderId,
      assetId,
      reportedBy: nurseId,
      reportedAt: new Date(Date.now() - 60_000),
      assignedTo: { toString: () => engineerId },
      status: 'IN_PROGRESS',
      save: async () => { saved = true; },
    };
    replaceMethod(WorkOrder as any, 'findOne', async () => order);

    const response = await request(app)
      .post(`/v1/work-orders/${workOrderId}/transitions`)
      .set('Cookie', cookieFor(engineerId, organisationA, 'ENGINEER'))
      .send({ action: 'complete', diagnosis: 'Replaced cable', safetyCheck: false })
      .expect(400);
    expect(response.body.error.code).toBe('SAFETY_CHECK_REQUIRED');
    expect(saved).toBe(false);
  });

  it('stores work-order evidence for the assigned engineer and keeps files tenant scoped', async () => {
    const order: any = {
      _id: workOrderId,
      id: workOrderId,
      orgId: organisationA,
      assignedTo: { toString: () => engineerId },
      status: 'IN_PROGRESS',
      attachments: [],
      save: async function () { return this; },
    };
    replaceMethod(WorkOrder as any, 'findOne', async () => order);
    replaceMethod(AuditLog as any, 'create', async () => [{ _id: 'audit-1' }]);
    let storedFile = '';
    try {
      const response = await request(app)
        .post(`/v1/work-orders/${workOrderId}/evidence`)
        .set('Cookie', cookieFor(engineerId, organisationA, 'ENGINEER'))
        .attach('file', Buffer.from('fake image bytes'), { filename: '../safety report.png', contentType: 'image/png' })
        .expect(201);
      expect(response.body.data.workOrder.attachments[0].fileName).toBe('safety_report.png');
      expect(order.attachments[0].storagePath).toContain(organisationA);
      storedFile = fileURLToPath(new URL(`../uploads/${order.attachments[0].storagePath}`, import.meta.url));
    } finally {
      if (storedFile) await unlink(storedFile);
    }
  });

  it('records repair evidence and closes the alert only after ward verification', async () => {
    const order: any = {
      _id: workOrderId,
      id: workOrderId,
      assetId,
      reportedBy: nurseId,
      reportedAt: new Date(Date.now() - 60_000),
      assignedTo: { toString: () => engineerId },
      status: 'IN_PROGRESS',
      save: async function () { return this; },
    };
    replaceMethod(WorkOrder as any, 'findOne', async () => order);
    replaceMethod(AuditLog as any, 'create', async () => [{ _id: 'audit-1' }]);
    let assetUpdate: unknown;
    replaceMethod(Asset as any, 'updateOne', async (...args) => { assetUpdate = args; return { modifiedCount: 1 }; });

    const complete = await request(app)
      .post(`/v1/work-orders/${workOrderId}/transitions`)
      .set('Cookie', cookieFor(engineerId, organisationA, 'ENGINEER'))
      .send({ action: 'complete', diagnosis: 'Replaced cable', safetyCheck: true, safetyNotes: 'Electrical safety passed', labourMinutes: 30 })
      .expect(200);
    expect(complete.body.data.workOrder.status).toBe('REPAIR_COMPLETE');
    expect(complete.body.data.workOrder.safetyCheck).toBe(true);
    expect(complete.body.data.workOrder.safetyNotes).toBe('Electrical safety passed');

    order.status = 'REPAIR_COMPLETE';
    const verified = await request(app)
      .post(`/v1/work-orders/${workOrderId}/transitions`)
      .set('Cookie', cookieFor(nurseId, organisationA, 'NURSE'))
      .send({ action: 'verify' })
      .expect(200);
    expect(verified.body.data.workOrder.status).toBe('CLOSED');
    expect(verified.body.data.workOrder.downtimeMinutes).toEqual(expect.any(Number));
    expect(assetUpdate).toEqual([
      { _id: assetId, orgId: organisationA },
      { $set: { status: 'ACTIVE', safetyState: 'SAFE' } },
    ]);
  });

  it('notifies organisation admins when response SLAs expire', async () => {
    replaceMethod(WorkOrder as any, 'find', () => ({
      select: async () => [{ _id: workOrderId, orgId: organisationA }],
    }));
    replaceMethod(WorkOrder as any, 'updateOne', async () => ({ modifiedCount: 1 }));
    replaceMethod(User as any, 'find', () => ({ select: async () => [{ _id: nurseId }] }));
    let inserted: any;
    replaceMethod(Notification as any, 'insertMany', async (items) => { inserted = items; return []; });

    await expect(processSlaEscalations(new Date())).resolves.toBe(1);
    expect(inserted).toEqual([
      expect.objectContaining({ orgId: organisationA, userId: nurseId, workOrderId, type: 'SLA_ESCALATION' }),
    ]);
  });
});
