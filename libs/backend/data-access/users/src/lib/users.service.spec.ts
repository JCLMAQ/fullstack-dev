import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  const first = jest.fn<() => Promise<object | null>>();
  const update = jest.fn<() => Promise<object | null>>();
  const create = jest.fn<() => Promise<object>>();
  const where = jest.fn(() => ({ first, update }));
  const getPrisma8 = jest.fn(async () => ({
    orm: { public: { User: { where, create } } },
  }));

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaClientService, useValue: { getPrisma8 } }],
    }).compile();

    service = module.get(UsersService);
  });

  it('looks up an active user through Prisma 8', async () => {
    const user = { email: 'user@example.com', isDeletedDT: null };
    first.mockResolvedValue(user);

    await expect(service.userStillActive(user.email)).resolves.toEqual(user);
    expect(getPrisma8).toHaveBeenCalledTimes(1);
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
    update.mockResolvedValue(null);

    await expect(service.updateUser({
      where: { id: 'user-id' },
      data: { firstName: { set: 'Alex' } },
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(update).toHaveBeenCalledWith({
      firstName: 'Alex',
      updatedAt: expect.any(Date),
    });
  });
});
