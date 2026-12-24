import { z } from 'zod';
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const loginSchema = z.object({
    body: z.object({
        email: z.string().email().max(254),
        password: z.string().min(1).max(128),
    }),
    params: z.object({}),
    query: z.object({}),
});
export const userSchema = z.object({
    body: z.object({
        name: z.string().trim().min(1).max(120),
        email: z.string().email().max(254),
        password: z.string().min(12).max(128),
        role: z.enum(['ADMIN', 'ENGINEER', 'NURSE']),
    }),
    params: z.object({}),
    query: z.object({}),
});
export const locationSchema = z.object({
    body: z.object({
        building: z.string().trim().min(1).max(120),
        floor: z.string().trim().min(1).max(50),
        room: z.string().trim().min(1).max(50),
    }),
    params: z.object({}),
    query: z.object({}),
});
export const assetSchema = z.object({
    body: z.object({
        name: z.string().trim().min(1).max(160),
        model: z.string().max(120).optional(),
        serial: z.string().max(120).optional(),
        locationId: id,
        assetCode: z.string().trim().min(1).max(80).optional(),
    }),
    params: z.object({}),
    query: z.object({}),
});
export const faultSchema = z.object({
    body: z.object({
        fault: z.string().trim().min(3).max(2000),
        urgency: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
    }),
    params: z.object({ id }),
    query: z.object({}),
});
export const transitionSchema = z.object({
    body: z.object({
        action: z.enum(['assign', 'start', 'complete', 'verify']),
        assignedTo: id.optional(),
        diagnosis: z.string().max(4000).optional(),
        safetyCheck: z.boolean().optional(),
    }),
    params: z.object({ id }),
    query: z.object({}),
});
export const idSchema = z.object({
    body: z.object({}).optional(),
    params: z.object({ id }),
    query: z.object({}),
});
export const listSchema = z.object({
    body: z.object({}),
    params: z.object({}),
    query: z.object({
        status: z.string().optional(),
        q: z.string().max(120).optional(),
        locationId: id.optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
    }),
});
