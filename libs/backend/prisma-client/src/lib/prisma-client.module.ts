import { createPrisma8Client } from '@db/prisma/client';
import { Module } from '@nestjs/common';
import { PrismaClientController } from './prisma-client.controller';
import { PRISMA_DB, PrismaClientService } from './prisma-client.service';

@Module({
  controllers: [PrismaClientController],
  providers: [
    {
      provide: PRISMA_DB,
      useFactory: () => {
        const url = process.env['DATABASE_URL']?.trim();
        if (!url) throw new Error('DATABASE_URL est requis.');
        return createPrisma8Client(url);
      },
    },
    PrismaClientService,
  ],
  exports: [PrismaClientService],
})
export class PrismaClientModule {}
