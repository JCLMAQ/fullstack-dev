import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { FilesService } from './files.service';

describe('FilesService', () => {
  let service: FilesService;

  const updateFirst = jest.fn<() => Promise<object | null>>();
  const file = {
    where: jest.fn().mockReturnThis(),
    include: jest.fn().mockReturnThis(),
    updateFirst,
  };
  const prisma = { getPrisma8: async () => ({ orm: { public: { File: file } } }) };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [FilesService, { provide: PrismaClientService, useValue: prisma }],
    }).compile();

    service = module.get(FilesService);
  });

  it('updates only an active file and normalizes the returned tags', async () => {
    updateFirst.mockResolvedValueOnce({ id: 'file', binaryData: null, tags: ['pdf', null] });
    await expect(service.update('file', { filename: 'report.pdf' })).resolves.toMatchObject({
      id: 'file', tags: ['pdf'],
    });
    expect(file.where).toHaveBeenCalledWith({ id: 'file', isDeleted: 0 });
    expect(updateFirst).toHaveBeenCalledWith({ filename: 'report.pdf' });
  });

  it('reports a missing file when no row was updated', async () => {
    updateFirst.mockResolvedValueOnce(null);
    await expect(service.update('missing', { filename: 'test' })).rejects.toMatchObject({ status: 404 });
  });
});
