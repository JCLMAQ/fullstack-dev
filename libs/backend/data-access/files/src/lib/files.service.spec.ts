import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { FilesService } from './files.service';

describe('FilesService', () => {
  let service: FilesService;

  const updateFirst = jest.fn<() => Promise<object | null>>();
  const file = {
    where: jest.fn().mockReturnThis(),
    with(apply: (query: unknown) => unknown) {
      return apply(this) || this;
    },
    orderBy: jest.fn().mockReturnThis(),
    all: async () => [],
    include: jest.fn().mockReturnThis(),
    updateFirst,
  };
  const prisma = { db: { orm: { public: { File: file } } } };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [FilesService, { provide: PrismaClientService, useValue: prisma }],
    }).compile();

    service = module.get(FilesService);
  });

  it('omits absent filters and keeps an explicit false download flag', async () => {
    await service.findAll({ mimeType: '', ownerId: 'owner', isPublicDownload: false });

    expect(file.where.mock.calls).toStrictEqual([
      [{ isDeleted: 0 }],
      [{ ownerId: 'owner' }],
      [{ isPublicDownload: false }],
    ]);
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
