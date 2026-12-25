import { BadRequestException } from '@nestjs/common';
import {
  prisma8Contract,
  type ModelPayload,
  type WhereDto,
} from '@db/prisma/client';
import {
  createData,
  modelRef,
  modelWrite,
  primaryFields,
  uniqueCriteria,
} from './model-query-input';
import { modelQueries, readPage, type Database } from './model-queries';

describe('Prisma namespaces', () => {
  it('resolves every contract model and its physical primary key', () => {
    for (const { namespace, model } of Object.values(prisma8Contract.roots)) {
      const key = namespace === 'public' ? model : `${namespace}.${model}`;
      expect(modelRef(key)).toEqual({ namespace, model });
      expect(primaryFields(key).length).toBeGreaterThan(0);
    }
  });

  it('rejects unknown and unqualified non-public models', () => {
    for (const key of [
      'Membership',
      'public.Membership',
      'iam.User',
      '__proto__',
    ]) {
      expect(() => modelQueries(key as never, {} as Database)).toThrow(
        BadRequestException,
      );
    }
  });

  it('converts zoned dates and validates the whole company key', () => {
    const validFrom = '2026-01-01T10:00:00+01:00';
    const key = { companyId: 'company', userId: 'user' };
    const data = createData('iam.Membership', {
      ...key,
      kind: 'INTERNAL',
      validFrom,
    });
    expect(data.validFrom).toEqual(new Date(validFrom));
    expect(uniqueCriteria('iam.Membership', { companyId_userId: key })).toEqual(
      key,
    );
    expect(() =>
      uniqueCriteria('iam.Membership', { userId: key.userId }),
    ).toThrow(BadRequestException);
  });

  it('keeps the company key consistent across composite connections', () => {
    const role = { connect: { companyId_id: { companyId: 'company', id: 'manager' } } };
    expect(modelWrite('iam.RoleAssignment', { role })).toEqual({
      companyId: 'company', roleId: 'manager',
    });
    for (const data of [{ role, companyId: 'other' }, { companyId: 'other', role }]) {
      expect(() => modelWrite('iam.RoleAssignment', data)).toThrow(BadRequestException);
    }
  });

  it('retains the native collection type and crosses namespaces in DTOs', async () => {
    const where: WhereDto<'iam.Membership'> = {
      company: { code: 'ACME' },
      user: { email: 'test@example.test' },
    };
    type Result = ModelPayload<
      'iam.Membership',
      {
        select: {
          company: { select: { code: true } };
          user: { select: { email: true } };
        };
      }
    >;
    const row: Result = {
      company: { code: 'ACME' },
      user: { email: 'test@example.test' },
    };
    const Membership = {
      where: () => Membership,
      select: () => ({ all: async () => [{ userId: 'u' }] }),
    };
    const db = { orm: { iam: { Membership } } } as unknown as Database;
    const rows = await readPage(db, 'iam.Membership', { where }, (query) =>
      query.select('userId').all(),
    );
    expect(rows[0].userId).toBe('u');
    expect(row.company.code).toBe('ACME');
  });
});
