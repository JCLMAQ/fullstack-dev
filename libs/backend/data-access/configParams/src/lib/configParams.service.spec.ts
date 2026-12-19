import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ConfigParamsService } from './configParams.service';

describe('ConfigParamsService', () => {
  let service: ConfigParamsService;

  const updateFirst = jest.fn<() => Promise<object | null>>();
  const deleteFirst = jest.fn<() => Promise<object | null>>();
  const where = jest.fn(() => ({ updateFirst, deleteFirst }));
  const prisma = { getPrisma8: async () => ({ orm: { public: { ConfigParam: { where } } } }) };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [ConfigParamsService, { provide: PrismaClientService, useValue: prisma }],
    }).compile();

    service = module.get(ConfigParamsService);
  });

  it('soft deletes an active parameter without removing the row', async () => {
    updateFirst.mockResolvedValueOnce({ id: 1, isDeleted: 1 });
    await expect(service.remove(1)).resolves.toMatchObject({ isDeleted: 1 });
    expect(where).toHaveBeenCalledWith({ id: 1, isDeleted: 0 });
    expect(updateFirst).toHaveBeenCalledWith({
      isDeleted: 1, isDeletedDT: expect.any(Date), updatedAt: expect.any(Date),
    });
    expect(deleteFirst).not.toHaveBeenCalled();
  });

  it('reports a missing parameter on permanent removal', async () => {
    deleteFirst.mockResolvedValueOnce(null);
    await expect(service.hardDelete(2)).rejects.toThrow('Config parameter not found');
    expect(where).toHaveBeenCalledWith({ id: 2 });
    expect(deleteFirst).toHaveBeenCalledTimes(1);
  });
});
