import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { PrismaClientModule } from './prisma-client.module';
import { PRISMA_DB, PrismaClientService } from './prisma-client.service';

describe('PrismaClientService', () => {
  it('connects and closes the injected client once per module lifecycle', async () => {
    const db = { connect: jest.fn(), close: jest.fn() };
    const module = await Test.createTestingModule({ imports: [PrismaClientModule] })
      .overrideProvider(PRISMA_DB).useValue(db).compile();
    await module.init();
    expect(module.get(PrismaClientService).db).toBe(db);
    expect(db.connect).toHaveBeenCalledTimes(1);
    await module.close();
    expect(db.close).toHaveBeenCalledTimes(1);
  });

  it('rejects a missing database URL before opening a connection', async () => {
    const env = jest.replaceProperty(process, 'env', { ...process.env, DATABASE_URL: ' ' });
    try {
      await expect(Test.createTestingModule({ imports: [PrismaClientModule] }).compile())
        .rejects.toThrow('DATABASE_URL');
    } finally {
      env.restore();
    }
  });
});
