import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AddressService } from './address.service';

describe('AddressService.update', () => {
  const Address = {
    where: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    first: jest.fn<() => Promise<object | null>>(),
    include: jest.fn().mockReturnThis(),
    forNoKeyUpdate: jest.fn().mockReturnThis(),
    updateAndCount: jest.fn(async () => 1),
    updateFirst: jest.fn<() => Promise<object>>(),
  };
  const User = {
    where: jest.fn().mockReturnThis(),
    forNoKeyUpdate: jest.fn().mockReturnThis(),
    firstOrThrow: jest.fn(async () => ({ id: 'owner' })),
  };
  const tx = { orm: { public: { Address, User } } };
  const transaction = jest.fn((run: (client: typeof tx) => Promise<object>) => run(tx));
  let service: AddressService;

  beforeEach(async () => {
    jest.clearAllMocks();
    Address.first.mockResolvedValue({ userId: 'owner' });
    const module = await Test.createTestingModule({
      providers: [AddressService, { provide: PrismaClientService, useValue: { db: { transaction } } }],
    }).compile();
    service = module.get(AddressService);
  });

  it('locks the owner and switches the primary address in one transaction', async () => {
    Address.updateFirst.mockResolvedValueOnce({ id: 1, isPrimary: true });
    await service.update(1, { isPrimary: { set: true } });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(User.where).toHaveBeenCalledWith({ id: 'owner' });
    expect(Address.where).toHaveBeenCalledWith({ userId: 'owner', isPrimary: true });
    expect(Address.updateAndCount).toHaveBeenCalledWith({ isPrimary: false });
    expect(Address.updateFirst).toHaveBeenCalledWith({ isPrimary: true });
    expect(User.firstOrThrow.mock.invocationCallOrder[0]).toBeLessThan(Address.updateAndCount.mock.invocationCallOrder[0]);
    expect(Address.updateAndCount.mock.invocationCallOrder[0]).toBeLessThan(Address.updateFirst.mock.invocationCallOrder[0]);
  });

  it('rejects the transaction if the final write fails', async () => {
    Address.updateFirst.mockRejectedValueOnce(new Error('failed write'));
    await expect(service.update(1, { isPrimary: true })).rejects.toBeInstanceOf(BadRequestException);
    await expect(transaction.mock.results[0].value).rejects.toThrow('failed write');
  });

  it('leaves other addresses untouched if the target is missing', async () => {
    Address.first.mockResolvedValueOnce(null);
    await expect(service.update(1, { isPrimary: true })).rejects.toBeInstanceOf(NotFoundException);
    expect(Address.updateAndCount).not.toHaveBeenCalled();
  });
});
