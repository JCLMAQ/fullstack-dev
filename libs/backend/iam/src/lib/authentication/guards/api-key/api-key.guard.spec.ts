import { PrismaClientService } from '@db/prisma-client';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { ApiKeysService } from '../../api-keys/api-keys.service';
import { ApiKeyGuard } from './api-key.guard';

it('rejects a matching key identifier when the secret is wrong', async () => {
  const keys = {
    extractIdFromApiKey: () => 'id',
    validate: async () => false,
  } as unknown as ApiKeysService;
  const first = async () => ({
    key: 'hash',
    user: { id: 'owner', isDeleted: 0 },
  });
  const where = () => ({ include: () => ({ first }) });
  const prisma = {
    db: { orm: { public: { ApiKey: { where } } } },
  } as unknown as PrismaClientService;
  const guard = new ApiKeyGuard(keys, prisma, new Reflector());
  const request = { headers: { authorization: 'ApiKey wrong' } };
  const ctx = new ExecutionContextHost(
    [request],
    class Controller {},
    () => undefined,
  );
  await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 401 });
  expect(request).not.toHaveProperty('user');
});
