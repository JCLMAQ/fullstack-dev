import { PrismaClient } from '@db/prisma/client';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { createPrisma8Client } from '../../../../prisma/src/lib/prisma8-client';

const connectionString = process.env['DATABASE_URL'] || 'postgresql://postgres:password@localhost:5432/postgres';
const adapter = new PrismaPg({ connectionString });

@Injectable()
export class PrismaClientService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private prisma8Client?: ReturnType<typeof createPrisma8Client>;

  constructor() {
    super({ adapter });
  }

  getPrisma8() {
    this.prisma8Client ??= createPrisma8Client(connectionString).catch((error: unknown) => {
      this.prisma8Client = undefined;
      throw error;
    });
    return this.prisma8Client;
  }

  async onModuleInit() {
    try {
        await this.$connect();
        console.log('✅ Prisma connected to database');
      } catch (error) {
        console.error('❌ Failed to connect to database:', error);
        throw error;
      }
  }

  async onModuleDestroy() {
    await Promise.all([
      this.$disconnect(),
      this.prisma8Client?.then((client) => client.close(), () => undefined),
    ]);
  }
}
