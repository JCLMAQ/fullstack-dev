import { PrismaClientService } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';
import { InvalidatedRefreshTokenError } from './invalid-refresh-token.error';

@Injectable()
export class RefreshTokenIdsStorage {
  constructor(private prismaService: PrismaClientService) {}

  async insert(userId: string, tokenId: string): Promise<void> {
    const db = this.prismaService.db;
    const key = this.getKey(userId);
    await db.execute(
      db.raw.sql`
      INSERT INTO "public"."RefreshToken" ("userId", "tokenId")
      VALUES (${key}, ${tokenId})
      ON CONFLICT ("userId") DO UPDATE SET "tokenId" = EXCLUDED."tokenId", "updatedAt" = CURRENT_TIMESTAMP
    `
        .affectedCount()
        .build(),
    );
  }

  async rotate(
    userId: string,
    previousId: string,
    nextId: string,
  ): Promise<void> {
    const changed = await this.prismaService.db.orm.public.RefreshToken.where({
      userId: this.getKey(userId),
      tokenId: previousId,
    }).updateAndCount({ tokenId: nextId });
    if (changed !== 1) throw new InvalidatedRefreshTokenError();
  }

  private getKey(userId: string): string {
    return `user-${userId}`;
  }
}
