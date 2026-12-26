import { Organisation } from './models/organisation.js';
import { RegistrationSession } from './models/registration-session.js';
import { User } from './models/user.js';
import {
  completeHospitalRegistration,
  resumeHospitalRegistration,
  startHospitalRegistration,
} from './services/registration.service.js';

const restore: Array<() => void> = [];

function replaceMethod(
  target: Record<string, any>,
  key: string,
  implementation: (...args: any[]) => any,
) {
  const original = target[key];
  target[key] = implementation;
  restore.push(() => {
    target[key] = original;
  });
}

afterEach(() => {
  for (const restoreMethod of restore.splice(0)) restoreMethod();
});

const hospitalDetails = {
  name: 'Example City Hospital',
  registrationNumber: 'REG-2026-01',
  registrationAuthority: 'State Health Authority',
  hospitalType: 'Multi-speciality',
  yearEstablished: null,
  numberOfBeds: 250,
  officialEmail: 'office@example.org',
  contactNumber: '+91 9876543210',
  address: '1 Hospital Road',
  city: 'Example City',
  state: 'Example State',
  pinCode: '123456',
};

describe('two-step hospital registration', () => {
  it('saves step one in a hashed, resumable session that expires in ten minutes', async () => {
    const now = new Date('2026-12-26T10:00:00.000Z');
    let saved: any;
    replaceMethod(Organisation as any, 'find', () => ({
      select: async () => [],
    }));
    replaceMethod(Organisation as any, 'findOne', async () => null);
    replaceMethod(RegistrationSession as any, 'deleteMany', async () => ({
      deletedCount: 0,
    }));
    replaceMethod(RegistrationSession as any, 'create', async (data) => {
      saved = data;
      return data;
    });

    const result = await startHospitalRegistration(hospitalDetails, now);
    expect(result.expiresAt.getTime() - now.getTime()).toBe(10 * 60 * 1000);
    expect(result.token).toHaveLength(43);
    expect(saved.tokenHash).not.toBe(result.token);
    expect(saved.tokenHash).toHaveLength(64);
    expect(saved.hospitalDetails).toEqual(hospitalDetails);
  });

  it('rejects and deletes an expired continuation token', async () => {
    let deletedHash: string | undefined;
    replaceMethod(RegistrationSession as any, 'findOne', async () => null);
    replaceMethod(RegistrationSession as any, 'deleteOne', async (filter) => {
      deletedHash = filter.tokenHash;
      return { deletedCount: 1 };
    });

    await expect(
      resumeHospitalRegistration('x'.repeat(43)),
    ).rejects.toMatchObject({
      statusCode: 410,
      code: 'REGISTRATION_EXPIRED',
    });
    expect(deletedHash).toHaveLength(64);
  });

  it('creates the first administrator and activates the hospital only after step two', async () => {
    const organisationId = '64b000000000000000000099';
    const session = {
      _id: 'session-1',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      hospitalDetails,
      toObject: () => ({ hospitalDetails }),
    };
    let createdOrganisation: any;
    let createdUser: any;
    let activation: any;
    let sessionDeleted = false;
    replaceMethod(RegistrationSession as any, 'deleteMany', async () => ({
      deletedCount: 0,
    }));
    replaceMethod(Organisation as any, 'find', () => ({
      select: async () => [],
    }));
    replaceMethod(Organisation as any, 'findOne', async () => null);
    replaceMethod(RegistrationSession as any, 'findOne', async () => session);
    replaceMethod(Organisation as any, 'create', async (data) => {
      createdOrganisation = data;
      return { _id: organisationId, id: organisationId };
    });
    replaceMethod(User as any, 'create', async (data) => {
      createdUser = data;
      return { _id: 'user-1' };
    });
    replaceMethod(Organisation as any, 'updateOne', async (...args) => {
      activation = args;
      return { modifiedCount: 1 };
    });
    replaceMethod(RegistrationSession as any, 'deleteOne', async () => {
      sessionDeleted = true;
      return { deletedCount: 1 };
    });

    const result = await completeHospitalRegistration({
      token: 't'.repeat(43),
      adminName: 'First Admin',
      adminEmail: 'Admin@Example.org',
      adminPassword: 'long-test-password',
    });

    expect(createdOrganisation).toEqual(
      expect.objectContaining({
        ...hospitalDetails,
        registrationStatus: 'PENDING_ADMIN',
      }),
    );
    expect(createdUser).toEqual(
      expect.objectContaining({
        orgId: organisationId,
        name: 'First Admin',
        email: 'admin@example.org',
        role: 'ADMIN',
      }),
    );
    expect(createdUser.passwordHash).not.toBe('long-test-password');
    expect(activation).toEqual([
      { _id: organisationId, registrationStatus: 'PENDING_ADMIN' },
      {
        $set: { registrationStatus: 'ACTIVE' },
        $unset: { registrationExpiresAt: 1 },
      },
    ]);
    expect(sessionDeleted).toBe(true);
    expect(result.organisation.id).toBe(organisationId);
  });
});
