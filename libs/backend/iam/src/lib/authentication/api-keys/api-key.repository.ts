import { ApiKey, Prisma } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ApiKeysRepository {
  constructor(private prisma: PrismaClientService) {}
  async createApiKey(data: Prisma.ApiKeyCreateInput): Promise<ApiKey> {
    const apikeyCreated = await this.prisma.apiKey.create({ data });
    return apikeyCreated;
  }

  async deleteApiKeys(userId: string): Promise<boolean> {
    // Delete all ApiKeys related to a User !!!
    const done = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ApiKeys: {
          deleteMany: {},
        },
      },
    });
    return !done;
  }

  async deleteOneApiKey(userId: string, apiKeyId: number): Promise<boolean> {
    const done = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ApiKeys: {
          delete: { id: apiKeyId },
        },
      },
    });
    return !done;
  }

  async findAllApiKeyforOneUser(userId: string): Promise<ApiKey[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.ApiKey.where({ userId }).all();
  }
}
