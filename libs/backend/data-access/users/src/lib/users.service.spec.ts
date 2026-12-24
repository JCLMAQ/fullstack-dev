import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { and } from '@prisma/orm-postgres/orm-client';
import { modelFilters, modelIncludes, modelWrite, type IncludeCollection } from '@db/prisma-client';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const first = jest.fn<() => Promise<object | null>>();
  const updateFirst = jest.fn<() => Promise<object | null>>();
  const create = jest.fn<() => Promise<object>>();
  const where = jest.fn(() => ({ first, updateFirst }));
  const getDb = jest.fn(() => ({
    orm: { public: { User: { where, create } } },
  }));

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaClientService, useValue: { get db() { return getDb(); } } }],
    }).compile();

    service = module.get(UsersService);
  });

  it('looks up an active user through Prisma 8', async () => {
    const user = { email: 'user@example.com', isDeletedDT: null };
    first.mockResolvedValue(user);

    await expect(service.userStillActive(user.email)).resolves.toEqual(user);
    expect(getDb).toHaveBeenCalledTimes(1);
    expect(where).toHaveBeenCalledTimes(1);
  });

  it('excludes a soft-deleted user', async () => {
    first.mockResolvedValue({ isDeletedDT: new Date() });

    await expect(service.userStillActive('user@example.com')).resolves.toBeNull();
  });

  it('writes the language link and normalizes dates on create', async () => {
    const email = 'user@example.com';
    create.mockResolvedValue({ email });

    await service.createUser({
      email,
      Language: { connect: { id: 2 } },
      dateOfBirth: '2000-01-01T00:00:00.000Z',
    });

    expect(create).toHaveBeenCalledWith({
      email,
      languageId: 2,
      dateOfBirth: new Date('2000-01-01T00:00:00.000Z'),
    });
  });

  it('reports an update when the user no longer exists', async () => {
    updateFirst.mockResolvedValue(null);

    await expect(service.updateUser({
      where: { id: 'user-id' },
      data: { firstName: { set: 'Alex' } },
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(updateFirst).toHaveBeenCalledWith({
      firstName: 'Alex',
      updatedAt: expect.any(Date),
    });
  });
});

describe('User Prisma 8 query inputs', () => {
  it('applies an organization filter through the relation predicate', () => {
    const eq = jest.fn(() => and());
    const some = jest.fn((predicate: (row: unknown) => unknown) => {
      predicate({ name: { eq } });
      return and();
    });

    modelFilters('User', { Orgs: { some } }, { Orgs: { some: { name: 'Acme' } } });

    expect(some).toHaveBeenCalledTimes(1);
    expect(eq).toHaveBeenCalledWith('Acme');
  });

  it('sorts and limits posts on the included relation', () => {
    const limit = jest.fn(() => ({ orderBy }));
    const desc = jest.fn();
    const orderBy = jest.fn((sort: (row: unknown) => unknown) => {
      sort({ createdAt: { desc } });
      return { limit };
    });
    const include = jest.fn((_key: string, refine: (query: unknown) => unknown) => {
      refine({ orderBy, limit });
    });

    modelIncludes('User', { include } as unknown as IncludeCollection, {
      Posts: { take: 3, orderBy: { createdAt: 'desc' } },
    });

    expect(include).toHaveBeenCalledWith('Posts', expect.any(Function));
    expect(desc).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(3);
  });

  it('uses the unique email constraint to create or connect a manager', () => {
    const email = 'manager@example.com';
    const create = jest.fn();
    const payload = modelWrite('User', {
      email: 'alex@example.com',
      manager: { connectOrCreate: { where: { email }, create: { email } } },
    });

    (payload['manager'] as (mutator: { create: typeof create }) => unknown)({ create });

    expect(create).toHaveBeenCalledWith({ email }, { onConflict: 'connect', conflictOn: ['email'] });
  });
});
