import type { ApiKey } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ApiKeysRepository {
  constructor(private prisma: PrismaClientService) {}
  async createApiKey(data: Pick<ApiKey, 'userId' | 'key' | 'uuid'>): Promise<ApiKey> {
    const db = this.prisma.db;
    return db.orm.public.ApiKey.create(data);
  }

  async deleteApiKeys(userId: string): Promise<boolean> {
    const db = this.prisma.db;
    return db.transaction(async (tx) => {
      const user = await tx.orm.public.User.where({ id: userId }).forUpdate().firstOrThrow();
      await tx.orm.public.ApiKey.where({ userId: user.id }).deleteAndCount();
      return false;
    });
  }

  async deleteOneApiKey(userId: string, apiKeyId: number): Promise<boolean> {
    const db = this.prisma.db;
    const deleted = await db.orm.public.ApiKey.where({ userId, id: apiKeyId }).deleteFirst();
    if (!deleted) throw new Error('API key not found for user');
    return false;
  }

  async findAllApiKeyforOneUser(userId: string): Promise<ApiKey[]> {
    const db = this.prisma.db;
    return db.orm.public.ApiKey.where({ userId }).all();
  }
}
