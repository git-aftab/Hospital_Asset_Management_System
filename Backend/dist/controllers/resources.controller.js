import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { User } from '../models/user.js';
import { Location } from '../models/location.js';
import { Asset } from '../models/asset.js';
import { WorkOrder } from '../models/work-order.js';
import { ApiError } from '../utils/api-error.js';
import { writeAudit } from '../services/audit.service.js';
const response = (res, data, status = 200) => res.status(status).json({ success: true, data });
export async function createUser(req, res) {
    const data = req.validated.body;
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
    return response(res, {
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            orgId: user.orgId,
        },
    }, 201);
}
export async function createLocation(req, res) {
    const location = await Location.create({
        ...req.validated.body,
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
export async function createAsset(req, res) {
    const data = req.validated.body;
    const location = await Location.findOne({
        _id: data.locationId,
        orgId: req.user.orgId,
        archivedAt: null,
    });
    if (!location)
        throw new ApiError(404, 'Location not found', 'NOT_FOUND');
    const asset = await Asset.create({
        ...data,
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
export async function listAssets(req, res) {
    const { q, status, locationId, page, limit } = req.validated.query;
    const filter = { orgId: req.user.orgId, archivedAt: null };
    if (status)
        filter.status = status;
    if (locationId)
        filter.locationId = locationId;
    if (q)
        filter.$or = ['name', 'assetCode', 'model', 'serial'].map((field) => ({
            [field]: {
                $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i',
            },
        }));
    const [assets, total] = await Promise.all([
        Asset.find(filter)
            .populate('locationId', 'building floor room')
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit),
        Asset.countDocuments(filter),
    ]);
    return response(res, { assets, pagination: { page, limit, total } });
}
export async function getAsset(req, res) {
    const asset = await Asset.findOne({
        _id: req.validated.params.id,
        orgId: req.user.orgId,
        archivedAt: null,
    }).populate('locationId', 'building floor room');
    if (!asset)
        throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
    return response(res, { asset });
}
export async function getAssetQr(req, res) {
    const asset = await Asset.findOne({
        _id: req.validated.params.id,
        orgId: req.user.orgId,
        archivedAt: null,
    }).select('_id');
    if (!asset)
        throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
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
    if (!asset)
        throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
    const workOrder = await WorkOrder.create({
        ...req.validated.body,
        assetId: asset._id,
        orgId: req.user.orgId,
        reportedBy: req.user.id,
    });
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
    const filter = { orgId: req.user.orgId };
    if (req.user.role === 'ENGINEER')
        filter.assignedTo = req.user.id;
    if (req.validated.query.status)
        filter.status = req.validated.query.status;
    const workOrders = await WorkOrder.find(filter)
        .populate('assetId', 'assetCode name')
        .populate('reportedBy', 'name')
        .populate('assignedTo', 'name')
        .sort({ reportedAt: -1 })
        .limit(req.validated.query.limit)
        .skip((req.validated.query.page - 1) * req.validated.query.limit);
    return response(res, { workOrders });
}
export async function transitionWorkOrder(req, res) {
    const { action, assignedTo, diagnosis, safetyCheck } = req.validated.body;
    const order = await WorkOrder.findOne({
        _id: req.validated.params.id,
        orgId: req.user.orgId,
    });
    if (!order)
        throw new ApiError(404, 'Work order not found', 'NOT_FOUND');
    const allowed = {
        assign: req.user.role === 'ADMIN' && order.status === 'OPEN',
        start: req.user.role === 'ENGINEER' &&
            order.assignedTo?.toString() === req.user.id &&
            order.status === 'ASSIGNED',
        complete: req.user.role === 'ENGINEER' &&
            order.assignedTo?.toString() === req.user.id &&
            order.status === 'IN_PROGRESS',
        verify: req.user.role === 'NURSE' && order.status === 'REPAIR_COMPLETE',
    }[action];
    if (!allowed)
        throw new ApiError(409, 'Transition is not permitted for this work order', 'INVALID_TRANSITION');
    if (action === 'assign') {
        if (!assignedTo ||
            !(await User.exists({
                _id: assignedTo,
                orgId: req.user.orgId,
                role: 'ENGINEER',
            })))
            throw new ApiError(400, 'A valid engineer in this organisation is required', 'INVALID_ASSIGNEE');
        order.assignedTo = assignedTo;
        order.status = 'ASSIGNED';
    }
    else if (action === 'start')
        order.status = 'IN_PROGRESS';
    else if (action === 'complete') {
        order.status = 'REPAIR_COMPLETE';
        order.diagnosis = diagnosis ?? '';
        order.safetyCheck = safetyCheck ?? false;
    }
    else {
        order.status = 'CLOSED';
        order.closedAt = new Date();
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
export async function archiveAsset(req, res) {
    const asset = await Asset.findOneAndUpdate({ _id: req.validated.params.id, orgId: req.user.orgId, archivedAt: null }, { $set: { archivedAt: new Date() } }, { new: true });
    if (!asset)
        throw new ApiError(404, 'Asset not found', 'NOT_FOUND');
    await writeAudit({
        orgId: req.user.orgId,
        actorId: req.user.id,
        action: 'ASSET_ARCHIVED',
        entityType: 'asset',
        entityId: asset._id,
    });
    return response(res, { asset });
}
