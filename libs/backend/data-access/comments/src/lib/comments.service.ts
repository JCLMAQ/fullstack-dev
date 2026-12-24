import * as Prisma from '@db/prisma';
import { Comment } from '@db/prisma';
import { createData, PrismaClientService, updateRow } from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { orderByField } from '@prisma/orm-postgres/orm-client';

interface CommentListOptions {
  skip?: number;
  take?: number;
  search?: string;
  where?: Partial<Pick<Comment, 'published' | 'isPublic' | 'isDeleted' | 'postId' | 'authorId'>>;
  orderBy?: { field: 'createdAt' | 'updatedAt' | 'numSeq' | 'orderComment'; direction: 'asc' | 'desc' };
}

@Injectable()
export class CommentsService {
  constructor(private prisma: PrismaClientService) {}

  async comment(where: { id: string }): Promise<Comment | null> {
    const db = this.prisma.db;
    return db.orm.public.Comment.where(where).first();
  }

  async comments(params: CommentListOptions): Promise<Comment[]> {
    const { skip, take, search, where, orderBy } = params;
    const db = this.prisma.db;
    const collection = db.orm.public.Comment;
    let rows = collection.where(where ?? {});
    if (search) {
      const pattern = `%${search}%`;
      rows = rows.where((row) => row.content.ilike(pattern));
    }

    const reverse = take !== undefined && take < 0;
    const { field, direction } = orderBy ?? { field: 'createdAt', direction: 'desc' };
    const sortDirection = reverse ? (direction === 'asc' ? 'desc' : 'asc') : direction;
    let page = rows.orderBy(orderByField(collection, field, sortDirection, [
      'createdAt', 'updatedAt', 'numSeq', 'orderComment',
    ]));
    if (skip !== undefined) page = page.offset(skip);
    if (take !== undefined) page = page.limit(Math.abs(take));
    const result = await page.all();
    return reverse ? result.reverse() : result;
  }

  async createComment(data: Prisma.CommentCreateInput): Promise<Comment> {
    return this.prisma.db.orm.public.Comment.create(createData('Comment', data));
  }

  async updateComment(params: {
    where: Prisma.CommentWhereUniqueInput;
    data: Prisma.CommentUpdateInput;
  }): Promise<Comment> {
    const { data, where } = params;
    return updateRow(this.prisma.db, 'Comment', where, data,
      (query, values) => query.updateFirst(values),
    );
  }

  async deleteComment(where: { id: string }): Promise<Comment> {
    const db = this.prisma.db;
    const deleted = await db.orm.public.Comment.where(where).deleteFirst();
    if (!deleted) throw new NotFoundException();
    return deleted;
  }
}
