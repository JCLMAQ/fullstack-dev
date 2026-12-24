import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Database } from './model-queries';

export const PRISMA_DB = Symbol('PRISMA_DB');

@Injectable()
export class PrismaClientService implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(PRISMA_DB) readonly db: Database) {}

  async onModuleInit() {
    await this.db.connect();
  }

  async onModuleDestroy() {
    await this.db.close();
  }
}
