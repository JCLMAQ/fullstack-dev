import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { FilesJcmService } from './files-jcm.service';

describe('FilesJcmService.createOrUpdateFile', () => {
  const File = {
    where: jest.fn().mockReturnThis(),
    forNoKeyUpdate: jest.fn().mockReturnThis(),
    first: jest.fn<() => Promise<object | null>>(),
    create: jest.fn<() => Promise<object>>(),
    updateFirst: jest.fn<() => Promise<object>>(),
  };
  const tx = { orm: { public: { File } } };
  const transaction = jest.fn((run: (client: typeof tx) => Promise<object>) => run(tx));
  const where = { storageName: 'upload.txt' };
  const create = {
    ...where, filename: 'upload.txt', originalName: 'original.txt',
    mimeType: 'text/plain', fileSize: 10, ownerId: 'owner',
  };
  const update = { downloadCount: { increment: 1 } };
  let service: FilesJcmService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [FilesJcmService, { provide: PrismaClientService, useValue: { db: { transaction } } }],
    }).useMocker(() => ({})).compile();
    service = module.get(FilesJcmService);
  });

  it('creates a missing file and preserves null tags', async () => {
    File.first.mockResolvedValueOnce(null);
    File.create.mockResolvedValueOnce({ ...create, tags: null });
    await expect(service.createOrUpdateFile({ where, create, update })).resolves.toEqual({ ...create, tags: null });
    expect(File.create).toHaveBeenCalledWith(create);
    expect(File.updateFirst).not.toHaveBeenCalled();
  });

  it('updates the locked row when a concurrent insert wins', async () => {
    File.first.mockResolvedValueOnce(null).mockResolvedValueOnce({ downloadCount: 3 });
    File.create.mockRejectedValueOnce({ code: '23505' });
    File.updateFirst.mockResolvedValueOnce({ tags: [], downloadCount: 4 });
    await expect(service.createOrUpdateFile({ where, create, update })).resolves.toEqual({ tags: [], downloadCount: 4 });
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(File.forNoKeyUpdate).toHaveBeenCalledTimes(2);
    expect(File.create).toHaveBeenCalledTimes(1);
    expect(File.updateFirst).toHaveBeenCalledWith({ downloadCount: 4 });
  });

  it('rethrows an unrelated uniqueness conflict without inserting twice', async () => {
    const conflict = { code: '23505' };
    File.first.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    File.create.mockRejectedValueOnce(conflict);
    await expect(service.createOrUpdateFile({ where, create, update })).rejects.toBe(conflict);
    expect(File.create).toHaveBeenCalledTimes(1);
    expect(File.updateFirst).not.toHaveBeenCalled();
  });

  it('never retries an update that violates a unique constraint', async () => {
    const conflict = { code: '23505' };
    File.first.mockResolvedValueOnce({ downloadCount: 3 });
    File.updateFirst.mockRejectedValueOnce(conflict);
    await expect(service.createOrUpdateFile({ where, create, update })).rejects.toBe(conflict);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(File.create).not.toHaveBeenCalled();
  });
});
