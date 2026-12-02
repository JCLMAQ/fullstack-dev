import { Prisma, RefreshToken } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

@Injectable()
export class RefreshTokenIdsStorageService {
  constructor(private prisma: PrismaClientService) {}

  async create(data: Prisma.RefreshTokenCreateInput): Promise<RefreshToken> {
    const db = await this.prisma.getPrisma8();
    const { createdAt, updatedAt, isDeletedDT, ...fields } = data;
    return db.orm.public.RefreshToken.create({
      ...fields,
      createdAt: typeof createdAt === 'string' ? new Date(createdAt) : createdAt,
      updatedAt: typeof updatedAt === 'string' ? new Date(updatedAt) : updatedAt,
      isDeletedDT: typeof isDeletedDT === 'string' ? new Date(isDeletedDT) : isDeletedDT,
    });
  }
}
