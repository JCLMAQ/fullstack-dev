import * as Prisma from '@db/prisma';
import { Post } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { or, orderByField } from '@prisma/orm-postgres/orm-client';

interface PostListOptions {
  skip?: number;
  take?: number;
  search?: string;
  where?: Partial<Pick<Post, 'published' | 'isPublic' | 'isDeleted' | 'ownerId' | 'orgId'>>;
  orderBy?: { field: 'createdAt' | 'updatedAt' | 'numSeq' | 'title'; direction: 'asc' | 'desc' };
}

@Injectable()
export class PostsService {
  constructor(private prisma: PrismaClientService) {}

  postSummaries(
    ownerId: string,
    take: number,
    skip: number,
    select: Prisma.SelectDto<'Post'> = { id: true, title: true, createdAt: true },
  ) {
    return this.prisma.query('Post').findMany({
      where: { ownerId, isDeleted: 0 },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select,
      take,
      skip,
    });
  }

  async postDetail(ownerId: string, id: string, select: Prisma.SelectDto<'Post'>) {
    const row = await this.prisma.query('Post').findFirst({
      where: { id, ownerId, isDeleted: 0 },
      select,
    });
    if (!row) return null;
    const { Tags, Categories, _count, ...post } = row;
    return {
      ...post,
      tags: Tags,
      categories: Categories,
      tagsCount: _count?.Tags,
      categoriesCount: _count?.Categories,
      groupsCount: _count?.groups,
      imagesCount: _count?.Images,
      filesCount: _count?.Files,
      commentsCount: _count?.Comments,
      likesCount: _count?.LikedBys,
    };
  }

  async post(where: { id: string }): Promise<Post | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.Post.where(where).first();
  }

  async posts(params: PostListOptions): Promise<Post[]> {
    const { skip, take, search, where, orderBy } = params;
    const db = await this.prisma.getPrisma8();
    const collection = db.orm.public.Post;
    let rows = collection.where(where ?? {});
    if (search) {
      const pattern = `%${search}%`;
      rows = rows.where((row) => or(row.title.ilike(pattern), row.content.ilike(pattern)));
    }

    const reverse = take !== undefined && take < 0;
    const { field, direction } = orderBy ?? { field: 'createdAt', direction: 'desc' };
    const sortDirection = reverse ? (direction === 'asc' ? 'desc' : 'asc') : direction;
    let page = rows.orderBy(orderByField(collection, field, sortDirection, [
      'createdAt', 'updatedAt', 'numSeq', 'title',
    ]));
    if (skip !== undefined) page = page.offset(skip);
    if (take !== undefined) page = page.limit(Math.abs(take));
    const result = await page.all();
    return reverse ? result.reverse() : result;
  }

  async createPost(data: Prisma.PostCreateInput): Promise<Post> {
    return this.prisma.query('Post').create({
      data,
    });
  }

  async updatePost(params: {
    where: Prisma.PostWhereUniqueInput;
    data: Prisma.PostUpdateInput;
  }): Promise<Post> {
    const { data, where } = params;
    return this.prisma.query('Post').update({
      data,
      where,
    });
  }

  async deletePost(where: { id: string }): Promise<Post> {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.Post.where(where).deleteFirst();
    if (!deleted) throw new NotFoundException();
    return deleted;
  }
}
