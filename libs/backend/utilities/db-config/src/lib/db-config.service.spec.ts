import { PrismaClientService } from '@db/prisma-client';
import { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { DbConfigService } from './db-config.service';

describe('DbConfigService', () => {
  let service: DbConfigService;

  const first = jest.fn<() => Promise<object | null>>();
  const where = jest.fn(() => ({ first }));
  const db = { orm: { public: { ConfigParam: { where } } } };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        DbConfigService,
        { provide: PrismaClientService, useValue: { db } },
        { provide: ConfigService, useValue: { get: () => 'fallback' } },
      ],
    }).compile();

    service = module.get(DbConfigService);
  });

  it('reads the requested setting through the injected client', async () => {
    first.mockResolvedValueOnce({ value: 'configured' });
    await expect(service.searchConfigParam('SETTING')).resolves.toBe('configured');
    expect(where).toHaveBeenCalledWith({ name: 'SETTING' });
  });

  it('falls back to the environment when the setting is absent', async () => {
    first.mockResolvedValueOnce(null);
    await expect(service.searchConfigParam('SETTING')).resolves.toBe('fallback');
  });
});
