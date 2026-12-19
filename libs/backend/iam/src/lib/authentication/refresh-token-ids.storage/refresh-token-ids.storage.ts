import { PrismaClientService } from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InvalidatedRefreshTokenError } from './invalid-refresh-token.error';

@Injectable()
export class RefreshTokenIdsStorage {
  constructor(
    private prismaService: PrismaClientService,
    private invalidatedRefreshTokenError: InvalidatedRefreshTokenError,
  ) {}

  async insert(userId: string, tokenId: string): Promise<void> {
    const db = await this.prismaService.getPrisma8();
    const key = this.getKey(userId);
    await db.execute(db.raw.sql`
      INSERT INTO "public"."RefreshToken" ("userId", "tokenId")
      VALUES (${key}, ${tokenId})
      ON CONFLICT ("userId") DO UPDATE SET "tokenId" = EXCLUDED."tokenId", "updatedAt" = CURRENT_TIMESTAMP
    `.affectedCount().build());
  }

  async validate(userId: string, tokenId: string): Promise<boolean> {
    const db = await this.prismaService.getPrisma8();
    const token = await db.orm.public.RefreshToken.where({ userId: this.getKey(userId) }).first();

    if (token?.tokenId !== tokenId) {
      throw new InvalidatedRefreshTokenError();
    }
    return token.tokenId === tokenId;
  }

  async invalidate(userId: string): Promise<void> {
    const db = await this.prismaService.getPrisma8();
    const deleted = await db.orm.public.RefreshToken.where({ userId: this.getKey(userId) }).deleteFirst();
    if (!deleted) throw new NotFoundException('Refresh token not found');
  }

  private getKey(userId: string): string {
    return `user-${userId}`;
  }
}
