import { z } from 'zod';
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const loginSchema = z.object({
  body: z.object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(128),
    orgId: id.optional(),
  }),
  params: z.object({}),
  query: z.object({}),
});
export const hospitalRegistrationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(160),
    registrationNumber: z.string().trim().min(1).max(100),
    registrationAuthority: z.string().trim().min(1).max(120),
    hospitalType: z.string().trim().min(1).max(100),
    yearEstablished: z
      .number()
      .int()
      .min(1800)
      .max(new Date().getFullYear())
      .optional()
      .nullable(),
    numberOfBeds: z.number().int().min(0).max(1_000_000).optional().nullable(),
    officialEmail: z.string().trim().email().max(254),
    contactNumber: z.string().trim().min(7).max(30),
    address: z.string().trim().min(1).max(300),
    city: z.string().trim().min(1).max(120),
    state: z.string().trim().min(1).max(120),
    pinCode: z.string().trim().min(1).max(20),
  }),
  params: z.object({}),
  query: z.object({}),
});
export const registrationResumeSchema = z.object({
  body: z.object({ token: z.string().min(40).max(100) }),
  params: z.object({}),
  query: z.object({}),
});
export const registrationCompleteSchema = z.object({
  body: z.object({
    token: z.string().min(40).max(100),
    adminName: z.string().trim().min(1).max(120),
    adminEmail: z.string().trim().email().max(254),
    adminPassword: z.string().min(12).max(128),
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
    department: z.string().trim().max(120).optional(),
  }),
  params: z.object({}),
  query: z.object({}),
});
export const userUpdateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().email().max(254).optional(),
    password: z.string().min(12).max(128).optional(),
    role: z.enum(['ADMIN', 'ENGINEER', 'NURSE']).optional(),
    department: z.string().trim().max(120).optional(),
  }).refine((body) => Object.keys(body).length > 0, 'Provide at least one user field to update'),
  params: z.object({ id }),
  query: z.object({}),
});
export const locationSchema = z.object({
  body: z.object({
    building: z.string().trim().min(1).max(120),
    department: z.string().trim().min(1).max(120),
    location: z.string().trim().min(1).max(160),
  }),
  params: z.object({}),
  query: z.object({}),
});
export const assetSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(160),
    category: z.string().trim().min(1).max(120),
    manufacturer: z.string().trim().max(120).optional(),
    model: z.string().max(120).optional(),
    riskClass: z.enum(['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW']),
    purchaseDate: z.coerce.date().optional(),
    purchaseCost: z.coerce.number().nonnegative().optional(),
    accessories: z.string().trim().max(2000).optional(),
    warrantyEnd: z.coerce.date().optional(),
    amcVendor: z.string().trim().max(160).optional(),
    amcStart: z.coerce.date().optional(),
    amcEnd: z.coerce.date().optional(),
    serial: z.string().max(120).optional(),
    building: z.string().trim().min(1).max(120),
    department: z.string().trim().min(1).max(120),
    location: z.string().trim().min(1).max(160),
    assetCode: z.string().trim().min(1).max(80).optional(),
  }),
  params: z.object({}),
  query: z.object({}),
});
export const assetUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(160).optional(),
      category: z.string().trim().min(1).max(120).optional(),
      manufacturer: z.string().trim().max(120).optional(),
      model: z.string().max(120).optional(),
      serial: z.string().max(120).optional(),
      locationId: id.optional(),
      riskClass: z.enum(['LIFE_SUPPORT', 'HIGH', 'MEDIUM', 'LOW']).optional(),
      purchaseDate: z.coerce.date().nullable().optional(),
      purchaseCost: z.coerce.number().nonnegative().optional(),
      accessories: z.string().trim().max(2000).optional(),
      warrantyEnd: z.coerce.date().nullable().optional(),
      amcVendor: z.string().trim().max(160).optional(),
      amcStart: z.coerce.date().nullable().optional(),
      amcEnd: z.coerce.date().nullable().optional(),
      nextMaintenanceAt: z.coerce.date().nullable().optional(),
    })
    .refine(
      (data) => Object.keys(data).length > 0,
      'At least one field is required',
    ),
  params: z.object({ id }),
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
    action: z.enum(['assign', 'acknowledge', 'start', 'complete', 'verify']),
    assignedTo: id.optional(),
    diagnosis: z.string().max(4000).optional(),
    safetyCheck: z.boolean().optional(),
    safetyNotes: z.string().max(2000).optional(),
    partsUsed: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          quantity: z.number().positive(),
        }),
      )
      .max(50)
      .optional(),
    labourMinutes: z.number().int().nonnegative().max(100000).optional(),
  }),
  params: z.object({ id }),
  query: z.object({}),
});
export const idSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id }),
  query: z.object({}),
});
export const scanSchema = z.object({
  body: z.object({ scannedAt: z.coerce.date().optional() }),
  params: z.object({ id }),
  query: z.object({}),
});
export const evidenceSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({ id, evidenceId: id }),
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
export const assetImportTemplateSchema = z.object({
  body: z.object({}),
  params: z.object({}),
  query: z.object({ columns: z.string().trim().min(1).max(300) }),
});
