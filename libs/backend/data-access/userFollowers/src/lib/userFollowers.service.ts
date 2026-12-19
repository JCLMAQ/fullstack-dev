import { Prisma, UserFollowerLink } from '@db/prisma';
import { atOrAfterCursor, createScalarFilters, PrismaClientService, toDate } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';

const { field: followField, filters: followFilters } = createScalarFilters({
  user_id: 'string',
  follower_id: 'string',
  createdAt: 'date',
  updatedAt: 'date',
});

function hasRelationFilter(where: Prisma.UserFollowerLinkWhereInput): boolean {
  const { user, follower, AND, OR, NOT } = where;
  return !!user || !!follower || [AND, OR, NOT].some((value) =>
    (Array.isArray(value) ? value : value ? [value] : []).some(hasRelationFilter));
}

function simpleConnect(input?: { connect?: Prisma.UserWhereUniqueInput }): string | undefined {
  const connect = input?.connect;
  if (input && Object.keys(input).length === 1 && connect && Object.keys(connect).length === 1 && typeof connect.id === 'string') {
    return connect.id;
  }
  return undefined;
}

function followError(message: string, cause: unknown): Error {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return Object.assign(new Error(`${message}: ${detail}`), { cause });
}

@Injectable()
export class UserFollowersService {
  constructor(private readonly prisma: PrismaClientService) {}

  // Create a new user follow relationship
  async create(data: Prisma.UserFollowerLinkCreateInput): Promise<UserFollowerLink> {
    try {
      const userId = simpleConnect(data.user);
      const followerId = simpleConnect(data.follower);
      if (userId !== undefined && followerId !== undefined) {
        const db = await this.prisma.getPrisma8();
        return await db.orm.public.UserFollowerLink
          .include('user')
          .include('follower')
          .create({
            user_id: userId,
            follower_id: followerId,
            createdAt: toDate(data.createdAt) ?? undefined,
            updatedAt: toDate(data.updatedAt) ?? undefined,
          });
      }

      return await this.prisma.query('UserFollowerLink').create({
        data,
        include: {
          user: true,
          follower: true,
        },
      });
    } catch (error) {
      throw followError('Failed to create user follow relationship', error);
    }
  }

  // Follow a user (simplified method)
  async followUser(userId: string, followerId: string): Promise<UserFollowerLink> {
    try {
      if (userId === followerId) {
        throw new Error('Users cannot follow themselves');
      }

      return await this.create({
        user: { connect: { id: userId } },
        follower: { connect: { id: followerId } },
      });
    } catch (error) {
      throw followError('Failed to follow user', error);
    }
  }

  // Unfollow a user (remove follow relationship)
  async unfollowUser(userId: string, followerId: string): Promise<UserFollowerLink> {
    try {
      const db = await this.prisma.getPrisma8();
      const follow = await db.orm.public.UserFollowerLink
        .where({ user_id: userId, follower_id: followerId })
        .include('user')
        .include('follower')
        .deleteFirst();
      if (!follow) throw new Error('Follow relationship not found');
      return follow;
    } catch (error) {
      throw followError('Failed to unfollow user', error);
    }
  }

  // Find all user follow relationships with optional filtering and pagination
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.UserFollowerLinkWhereUniqueInput;
    where?: Prisma.UserFollowerLinkWhereInput;
    orderBy?: Prisma.UserFollowerLinkOrderByWithRelationInput;
  }): Promise<UserFollowerLink[]> {
    try {
      const { skip, take, cursor, where, orderBy } = params;
      if (hasRelationFilter(where ?? {}) || (cursor && hasRelationFilter(cursor)) ||
          orderBy?.user || orderBy?.follower) {
        return await this.prisma.query('UserFollowerLink').findMany({
          ...params,
          orderBy: orderBy ?? { createdAt: 'desc' },
          include: { user: true, follower: true },
        });
      }

      const db = await this.prisma.getPrisma8();
      const collection = db.orm.public.UserFollowerLink;
      let query = collection.include('user').include('follower')
        .where((row) => and(...followFilters(row, where ?? {})));
      const reverse = take !== undefined && take < 0;
      const order = Object.entries(orderBy ?? { createdAt: 'desc' }).map(([key, sort]) => {
        if (sort !== 'asc' && sort !== 'desc') throw new Error('Invalid follow relationship sort order');
        const direction = reverse ? (sort === 'asc' ? 'desc' : 'asc') : sort;
        return { field: followField(key), direction, nulls: direction === 'asc' ? 'last' : 'first' } as const;
      });

      if (cursor) {
        const { user_id_follower_id: key, ...filters } = cursor;
        if (!key) throw new Error('A user ID and follower ID are required');
        const anchor = await collection.where((row) => and(
          row.user_id.eq(key.user_id), row.follower_id.eq(key.follower_id),
          ...followFilters(row, filters),
        )).first();
        if (!anchor) return [];
        query = query.where((row) => atOrAfterCursor(row, anchor, order));
      }

      for (const { field, direction } of order) {
        query = query.orderBy((row) => direction === 'asc' ? row[field].asc() : row[field].desc());
      }
      if (skip !== undefined) query = query.offset(skip);
      if (take !== undefined) query = query.limit(Math.abs(take));
      const follows = await query.all();
      return reverse ? follows.reverse() : follows;
    } catch (error) {
      throw followError('Failed to fetch user follow relationships', error);
    }
  }

  // Find a specific follow relationship by user and follower IDs
  async findOne(userId: string, followerId: string): Promise<UserFollowerLink | null> {
    try {
      const db = await this.prisma.getPrisma8();
      return (await db.orm.public.UserFollowerLink
        .where({ user_id: userId, follower_id: followerId })
        .include('user')
        .include('follower')
        .first()) ?? null;
    } catch (error) {
      throw followError('Failed to fetch follow relationship', error);
    }
  }

  // Check if a user follows another user
  async isFollowing(userId: string, followerId: string): Promise<boolean> {
    try {
      const followRelation = await this.findOne(userId, followerId);
      return followRelation !== null;
    } catch (error) {
      throw followError('Failed to check follow relationship', error);
    }
  }

  // Get all followers of a specific user
  async getFollowers(userId: string): Promise<UserFollowerLink[]> {
    try {
      return await this.findAll({
        where: { user_id: userId },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to fetch followers', error);
    }
  }

  // Get all users that a specific user is following
  async getFollowing(followerId: string): Promise<UserFollowerLink[]> {
    try {
      return await this.findAll({
        where: { follower_id: followerId },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to fetch following users', error);
    }
  }

  // Count followers for a specific user
  async countFollowers(userId: string): Promise<number> {
    try {
      const db = await this.prisma.getPrisma8();
      const { total } = await db.orm.public.UserFollowerLink.where({ user_id: userId }).aggregate((row) => ({
          total: row.count(),
        }));
      return total;
    } catch (error) {
      throw followError('Failed to count followers', error);
    }
  }

  // Count users that a specific user is following
  async countFollowing(followerId: string): Promise<number> {
    try {
      const db = await this.prisma.getPrisma8();
      const { total } = await db.orm.public.UserFollowerLink.where({ follower_id: followerId }).aggregate(
          (row) => ({ total: row.count() }),
        );
      return total;
    } catch (error) {
      throw followError('Failed to count following users', error);
    }
  }

  // Get mutual follows (users who follow each other)
  async getMutualFollows(userId: string): Promise<UserFollowerLink[]> {
    try {
      // Get users that this user follows
      const following = await this.getFollowing(userId);
      const followingIds = following.map(f => f.user_id);

      // Get followers who are also being followed by this user
      return await this.findAll({
        where: {
          user_id: userId,
          follower_id: { in: followingIds },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to fetch mutual follows', error);
    }
  }

  // Get users with most followers
  async getMostFollowedUsers(limit = 10): Promise<{ user_id: string; _count: number }[]> {
    try {
      const db = await this.prisma.getPrisma8();
      const rows = await db.query(db.raw.sql`
        SELECT "user_id", COUNT(*) AS "_count"
        FROM "public"."UserFollowerLink"
        GROUP BY "user_id"
        ORDER BY "_count" DESC
        LIMIT ${limit}
      `.returnsRow({ user_id: 'pg/text@1', _count: 'pg/int8@1' }).build());
      return rows.map((row) => ({ ...row, _count: Number(row._count) }));
    } catch (error) {
      throw followError('Failed to get most followed users', error);
    }
  }

  // Get users who follow the most users
  async getMostActiveFollowers(limit = 10): Promise<{ follower_id: string; _count: number }[]> {
    try {
      const db = await this.prisma.getPrisma8();
      const rows = await db.query(db.raw.sql`
        SELECT "follower_id", COUNT(*) AS "_count"
        FROM "public"."UserFollowerLink"
        GROUP BY "follower_id"
        ORDER BY "_count" DESC
        LIMIT ${limit}
      `.returnsRow({ follower_id: 'pg/text@1', _count: 'pg/int8@1' }).build());
      return rows.map((row) => ({ ...row, _count: Number(row._count) }));
    } catch (error) {
      throw followError('Failed to get most active followers', error);
    }
  }

  // Get recent follow relationships (latest follows across all users)
  async getRecentFollows(limit = 20): Promise<UserFollowerLink[]> {
    try {
      return await this.findAll({
        take: limit,
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to get recent follows', error);
    }
  }

  // Get follow relationships for multiple users
  async getFollowsForUsers(userIds: string[]): Promise<UserFollowerLink[]> {
    try {
      return await this.findAll({
        where: {
          user_id: {
            in: userIds,
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to fetch follows for users', error);
    }
  }

  // Get follow relationships by date range
  async getFollowsByDateRange(startDate: Date, endDate: Date): Promise<UserFollowerLink[]> {
    try {
      return await this.findAll({
        where: {
          createdAt: {
            gte: startDate,
            lte: endDate,
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      throw followError('Failed to fetch follows by date range', error);
    }
  }

  // Toggle follow (follow if not following, unfollow if following)
  async toggleFollow(userId: string, followerId: string): Promise<{ action: 'followed' | 'unfollowed'; follow?: UserFollowerLink }> {
    try {
      if (userId === followerId) {
        throw new Error('Users cannot follow themselves');
      }

      const existingFollow = await this.findOne(userId, followerId);

      if (existingFollow) {
        await this.unfollowUser(userId, followerId);
        return { action: 'unfollowed' };
      } else {
        const newFollow = await this.followUser(userId, followerId);
        return { action: 'followed', follow: newFollow };
      }
    } catch (error) {
      throw followError('Failed to toggle follow', error);
    }
  }

  // Get user follow statistics
  async getUserFollowStats(userId: string): Promise<{
    followersCount: number;
    followingCount: number;
    mutualFollowsCount: number;
    recentFollowers: UserFollowerLink[];
    recentFollowing: UserFollowerLink[];
  }> {
    try {
      const [followersCount, followingCount, mutualFollows, recentFollowers, recentFollowing] = await Promise.all([
        this.countFollowers(userId),
        this.countFollowing(userId),
        this.getMutualFollows(userId),
        this.findAll({
          where: { user_id: userId },
          take: 5,
          orderBy: { createdAt: 'desc' },
        }),
        this.findAll({
          where: { follower_id: userId },
          take: 5,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      return {
        followersCount,
        followingCount,
        mutualFollowsCount: mutualFollows.length,
        recentFollowers,
        recentFollowing,
      };
    } catch (error) {
      throw followError('Failed to get user follow stats', error);
    }
  }

  // Get suggested users to follow (users followed by users you follow, but not followed by you)
  async getSuggestedUsers(userId: string, limit = 10): Promise<string[]> {
    try {
      // Get users that this user follows
      const following = await this.getFollowing(userId);
      const followingIds = following.map(f => f.user_id);

      if (followingIds.length === 0) {
        return [];
      }

      // Get users followed by users that this user follows
      const suggestedFollows = await this.findAll({
        where: {
          follower_id: { in: followingIds },
          user_id: { not: userId }, // Exclude self
        },
      });

      // Get already following users to exclude them
      const alreadyFollowing = following.map(f => f.user_id);

      // Filter out users already followed and get unique suggestions
      const suggestions = suggestedFollows
        .map(f => f.user_id)
        .filter(id => !alreadyFollowing.includes(id))
        .filter((id, index, array) => array.indexOf(id) === index) // Remove duplicates
        .slice(0, limit);

      return suggestions;
    } catch (error) {
      throw followError('Failed to get suggested users', error);
    }
  }
}
