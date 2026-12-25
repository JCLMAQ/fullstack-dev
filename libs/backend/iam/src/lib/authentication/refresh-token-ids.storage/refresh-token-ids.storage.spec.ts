import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { InvalidatedRefreshTokenError } from './invalid-refresh-token.error';
import { RefreshTokenIdsStorage } from './refresh-token-ids.storage';

it('consumes only the exact refresh token and rejects replay', async () => {
  const updateAndCount = jest
    .fn<() => Promise<number>>()
    .mockResolvedValueOnce(1)
    .mockResolvedValueOnce(0);
  const where = jest.fn(() => ({ updateAndCount }));
  const prisma = {
    db: { orm: { public: { RefreshToken: { where } } } },
  } as unknown as PrismaClientService;
  const storage = new RefreshTokenIdsStorage(prisma);
  await storage.rotate('owner', 'original', 'next');
  expect(where).toHaveBeenCalledWith({
    userId: 'user-owner',
    tokenId: 'original',
  });
  await expect(
    storage.rotate('owner', 'original', 'next'),
  ).rejects.toBeInstanceOf(InvalidatedRefreshTokenError);
});
