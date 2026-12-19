import { PrismaClientModule } from '@db/prisma-client';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { PostsResolver } from './posts.resolver';

@Module({
  controllers: [PostsController],
  providers: [PostsService, PostsResolver],
  exports: [PostsService],
  imports: [PrismaClientModule, ConfigModule],
})
export class PostsModule {}
