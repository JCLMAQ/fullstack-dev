import * as Prisma from '@db/prisma';
import { Post } from '@db/prisma';
import { createData, PrismaClientService, updateRow, projectFields } from '@db/prisma-client';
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
    const posts = this.prisma.db.orm.public.Post
      .where({ ownerId, isDeleted: 0 })
      .orderBy((row) => row.createdAt.desc())
      .orderBy((row) => row.id.asc())
      .offset(skip)
      .limit(take);
    return projectFields('Post', posts, { select }).all();
  }

  async postDetail(ownerId: string, id: string, select: Prisma.SelectDto<'Post'>) {
    const postQuery = this.prisma.db.orm.public.Post.where({ id, ownerId, isDeleted: 0 });
    const row = await projectFields('Post', postQuery, { select }).first();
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
    const db = this.prisma.db;
    return db.orm.public.Post.where(where).first();
  }

  async posts(params: PostListOptions): Promise<Post[]> {
    const { skip, take, search, where, orderBy } = params;
    const db = this.prisma.db;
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
    return this.prisma.db.orm.public.Post.create(createData('Post', data));
  }

  async updatePost(params: {
    where: Prisma.PostWhereUniqueInput;
    data: Prisma.PostUpdateInput;
  }): Promise<Post> {
    const { data, where } = params;
    return updateRow(this.prisma.db, 'Post', where, data,
      (query, values) => query.updateFirst(values),
    );
  }

  async deletePost(where: { id: string }): Promise<Post> {
    const db = this.prisma.db;
    const deleted = await db.orm.public.Post.where(where).deleteFirst();
    if (!deleted) throw new NotFoundException();
    return deleted;
  }
}
