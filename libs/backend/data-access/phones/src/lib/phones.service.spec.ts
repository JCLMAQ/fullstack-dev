import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PhonesService } from './phones.service';

describe('PhonesService', () => {
  const create = jest.fn(async (data: object) => data);
  const deleteFirst = jest.fn(async () => null);
  const updateAndCount = jest.fn(async () => 1);
  const firstOrThrow = jest.fn(async () => ({ id: 'owner' }));
  const Phone = {
    where: jest.fn(() => ({ deleteFirst, updateAndCount })),
    include: jest.fn(() => ({ create })),
  };
  const User = { where: jest.fn(() => ({ forNoKeyUpdate: () => ({ firstOrThrow }) })) };
  const tx = { orm: { public: { Phone, User } } };
  const transaction = jest.fn((run: (client: typeof tx) => Promise<object>) => run(tx));
  const db = { orm: { public: { Phone } }, transaction };
  let service: PhonesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [PhonesService, { provide: PrismaClientService, useValue: { db } }],
    }).compile();
    service = module.get(PhonesService);
  });

  it('locks the owner and clears the previous primary before inserting a primary phone', async () => {
    const data = { userId: 'owner', countryCode: '+32', countryIso: 'BE', number: '123', isPrimary: true };
    await expect(service.create(data)).resolves.toEqual(data);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(User.where).toHaveBeenCalledWith({ id: 'owner' });
    expect(Phone.where).toHaveBeenCalledWith({ userId: 'owner', isPrimary: true });
    expect(updateAndCount).toHaveBeenCalledWith({ isPrimary: false });
    expect(firstOrThrow.mock.invocationCallOrder[0]).toBeLessThan(updateAndCount.mock.invocationCallOrder[0]);
    expect(updateAndCount.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]);
  });

  it('maps a connected user to its foreign key without changing the primary phone', async () => {
    const data = { countryCode: '+32', countryIso: 'BE', number: '123' };
    await service.create({ ...data, user: { connect: { id: 'owner' } } });
    expect(create).toHaveBeenCalledWith({ ...data, userId: 'owner' });
    expect(Phone.include).toHaveBeenCalledWith('user');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects an incomplete unique key before a delete', async () => {
    await expect(service.delete({} as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(deleteFirst).not.toHaveBeenCalled();
  });

  it('reports a missing phone as a 404', async () => {
    await expect(service.delete({ id: 8 })).rejects.toBeInstanceOf(NotFoundException);
    expect(deleteFirst).toHaveBeenCalledTimes(1);
  });
});
