import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { PrismaClientService } from '@db/prisma-client';
import { AvatarService } from './avatar.service';

describe('File-backed avatars', () => {
  const active = { ownerId: 'owner', profileUserId: 'owner', category: 'avatar', isDeleted: 0 };
  const file = {
    where: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    first: jest.fn<() => Promise<object | null>>(),
    create: jest.fn(async () => ({ id: 'avatar' })),
    updateFirst: jest.fn(async () => ({ id: 'avatar' })),
  };
  const user = {
    where: jest.fn().mockReturnThis(),
    forNoKeyUpdate: jest.fn().mockReturnThis(),
    first: jest.fn(async () => ({ id: 'owner' })),
  };
  const orm = { public: { User: user, File: file } };
  const prisma = {
    getPrisma8: async () => ({
      orm,
      transaction: (run: (tx: { orm: typeof orm }) => Promise<unknown>) => run({ orm }),
    }),
  };

  it('creates, replaces, reads and soft deletes only the owner’s profile avatar', async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [AvatarService, { provide: PrismaClientService, useValue: prisma }],
    }).compile();
    const avatars = moduleRef.get(AvatarService);
    const data = 'data:image/png;base64,YQ==';
    file.first.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'avatar' }).mockResolvedValueOnce({ data });
    await expect(avatars.saveAvatarBase64('owner', data, 'a.png')).resolves.toBe('avatar');
    expect(file.create).toHaveBeenCalledWith(expect.objectContaining({ ...active, data }));
    await expect(avatars.saveAvatarBase64('owner', data, 'b.png')).resolves.toBe('avatar');
    expect(file.create).toHaveBeenCalledTimes(1);
    expect(file.where).toHaveBeenLastCalledWith({ id: 'avatar', ...active });
    expect(file.updateFirst).toHaveBeenCalledWith(expect.objectContaining({ originalName: 'b.png' }));
    await expect(avatars.getAvatarBase64('owner')).resolves.toBe(data);
    expect(file.where).toHaveBeenLastCalledWith(active);
    await avatars.deleteAvatar('owner');
    expect(file.where).toHaveBeenLastCalledWith(active);
    expect(file.updateFirst).toHaveBeenLastCalledWith({ isDeleted: 1, isDeletedDT: expect.any(Date) });
    await moduleRef.close();
  });
});
