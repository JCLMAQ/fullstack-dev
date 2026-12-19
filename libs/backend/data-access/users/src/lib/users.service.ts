import { Address, Organization, Prisma, type SelectDto, User, UserWithBasicRelations, UserWithRelations } from '@db/prisma';
import { atOrAfterCursor, createScalarFilters, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { modelFilters, modelIncludes, modelWrite, type IncludeCollection } from '@db/prisma-client';

type UserCollection = Awaited<ReturnType<PrismaClientService['getPrisma8']>>['orm']['public']['User'];

const scalarFields = {
  id: 'string', email: 'string', numSeq: 'number', isDeleted: 'number',
  firstName: 'string', lastName: 'string', nickName: 'string', photoUrl: 'string',
  emergencyContactName: 'string', emergencyContactPhone: 'string', jobTitle: 'string',
  title: 'string', position: 'string', Gender: 'string', tfaSecret: 'string',
  passWordFaker: 'string', managerId: 'string', languageId: 'number', groupId: 'number',
  published: 'boolean', isPublic: 'boolean', hasEmergencyContact: 'boolean', isTfaEnable: 'boolean',
  createdAt: 'date', updatedAt: 'date', isDeletedDT: 'date', dateOfBirth: 'date',
  isValidated: 'date', isSuspended: 'date',
} as const;
const { field: userField } = createScalarFilters(scalarFields);

function userFilters(row: unknown, where: Prisma.UserWhereInput) {
  return modelFilters('User', row, where);
}

function withBasicLinks(collection: UserCollection) {
  return collection
    .include('Address')
    .include('Orgs')
    .include('Followers', (followers) => followers.include('follower'));
}

const allLinks = [
  'manager',
  'Team',
  'Profiles',
  'Groups',
  'Posts',
  'Comments',
  'Stories',
  'Tasks',
  'Todo',
  'TodosAuthor',
  'TasksAuthor',
  'Address',
  'Phones',
  'Orgs',
  'ownedFiles',
  'uploadedFiles',
  'profileFiles',
  'uploadedImages',
  'profileImages',
  'ChangesLogs',
  'posts_liked',
] as const satisfies readonly (Exclude<keyof UserWithRelations, keyof User | 'Followers' | 'Followings'>)[];

function withAllLinks(collection: UserCollection) {
  // The list enumerates the scalar projections of each related model.
  // Keep the collection type fixed while applying these independent includes.
  let query = collection;
  for (const link of allLinks) {
    query = query.include(link) as unknown as UserCollection;
  }
  return query
    .include('Followers', (followers) => followers.include('follower'))
    .include('Followings', (followings) => followings.include('user').include('follower'));
}

type UserListOptions = {
  skip?: number;
  take?: number;
  cursor?: Prisma.UserWhereUniqueInput;
  where?: Prisma.UserWhereInput;
  orderBy?: Prisma.UserOrderByWithRelationInput;
};

function uniqueFilter(where: Prisma.UserWhereUniqueInput) {
  if (typeof where.id !== 'string' && typeof where.email !== 'string') {
    throw new BadRequestException('A user ID or email is required');
  }
  return where;
}

function userWrite(data: Prisma.UserCreateInput | Prisma.UserUpdateInput, update = false) {
  const values = modelWrite('User', data, update);
  for (const [relation, field] of [['Language', 'languageId'], ['manager', 'managerId']] as const) {
    const input = data[relation];
    const connect = input?.connect;
    if (input && connect && Object.keys(input).length === 1 && Object.keys(connect).length === 1 &&
        connect.id !== undefined && values[field] === undefined) {
      values[field] = connect.id;
      delete values[relation];
    }
  }
  return values;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaClientService) {}

  async viewer(id: string, select: SelectDto<'User'>) {
    const row = await this.prisma.query('User').findFirst({
      where: { id, isDeleted: 0, isSuspended: null },
      select,
    });
    if (!row) return null;
    const { Orgs, ...user } = row;
    return { ...user, organizations: Orgs };
  }

  async user(where: Prisma.UserWhereUniqueInput): Promise<User | null> {
    return this.getOneUserByUnique(where);
  }

  async users(options: UserListOptions): Promise<UserWithBasicRelations[]> {
    const page = await this.userPage(options);
    if (!page) return [];
    // Prisma 8 types JSON payloads as readonly. The decoded values have the same API shape.
    const users = await withBasicLinks(page.query)
      .include('Followings', (followings) => followings.include('user'))
      .all() as UserWithBasicRelations[];
    return page.reverse ? users.reverse() : users;
  }

  private async userPage({ skip, take, cursor, where, orderBy }: UserListOptions) {
    const db = await this.prisma.getPrisma8();
    const collection = db.orm.public.User;
    let query = collection.where((row) => and(...userFilters(row, where ?? {})));
    const reverse = take !== undefined && take < 0;
    const entries = Object.entries(orderBy ?? {}).filter(([, value]) => value !== undefined);
    if (!entries.length && cursor) entries.push(['id', 'asc']);
    const order = entries.map(([key, value]) => {
      const field = userField(key);
      const sort = typeof value === 'string' ? value : 'sort' in value ? value.sort : undefined;
      if (sort !== 'asc' && sort !== 'desc') throw new BadRequestException('Invalid user sort order');
      const direction = reverse ? (sort === 'asc' ? 'desc' : 'asc') : sort;
      const nulls = (typeof value !== 'string' && 'nulls' in value ? value.nulls : undefined) ?? (sort === 'asc' ? 'last' : 'first');
      return { field, direction, nulls: reverse ? (nulls === 'first' ? 'last' : 'first') : nulls } as const;
    });

    if (cursor) {
      const anchor = await collection.where((row) => and(...userFilters(row, uniqueFilter(cursor)))).first();
      if (!anchor) return null;
      query = query.where((row) => atOrAfterCursor(row, anchor, order));
    }
    for (const { field, direction, nulls } of order) {
      query = query.orderBy((row, { fns }) => {
        if (scalarFields[field] === 'boolean') {
          const value = fns.raw`CAST(${row[field]} AS integer)`.returns('pg/int4@1');
          return direction === 'asc' ? value.asc({ nulls }) : value.desc({ nulls });
        }
        const value = row[field] as typeof row.email;
        return direction === 'asc' ? value.asc({ nulls }) : value.desc({ nulls });
      });
    }
    if (skip !== undefined) query = query.offset(skip);
    if (take !== undefined) query = query.limit(Math.abs(take));
    return { query, reverse };
  }

  async createUser(data: Prisma.UserCreateInput): Promise<User> {
    const db = await this.prisma.getPrisma8();
    return await db.orm.public.User.create({ ...userWrite(data), email: data.email }) as User;
  }

  async updateUser({ where, data }: { where: Prisma.UserWhereUniqueInput; data: Prisma.UserUpdateInput }): Promise<User> {
    const fields = userWrite(data, true);
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User
      .where((row) => and(...userFilters(row, uniqueFilter(where))))
      .updateFirst({ ...fields, updatedAt: (fields['updatedAt'] as Date | undefined) ?? new Date() });
    if (!user) throw new NotFoundException('User not found');
    return user as User;
  }

  async deleteUser(where: Prisma.UserWhereUniqueInput): Promise<User> {
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User.where((row) => and(...userFilters(row, uniqueFilter(where)))).deleteFirst();
    if (!user) throw new NotFoundException('User not found');
    return user as User;
  }

  async getUserOrganizations({ id }: { id?: string }): Promise<Organization[]> {
    if (!id) throw new BadRequestException('Either id  must be provided');
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User.where({ id }).include('Orgs').first();
    if (!user) throw new NotFoundException('User not found');
    return user.Orgs as Organization[];
  }

  async getUserAddresses(userId: string): Promise<Address[]> {
    if (!userId) throw new BadRequestException('userId must be provided');
    const db = await this.prisma.getPrisma8();
    return db.orm.public.Address.where({ userId }).all();
  }

  async getAllUsersWithAllLinks(): Promise<UserWithRelations[]> {
    const db = await this.prisma.getPrisma8();
    return await withAllLinks(db.orm.public.User).all() as unknown as UserWithRelations[];
  }

  async getAllUsersWithBasicLinks(): Promise<UserWithBasicRelations[]> {
    const db = await this.prisma.getPrisma8();
    return await withBasicLinks(db.orm.public.User)
      .include('Followings', (followings) => followings.include('user').include('follower'))
      .all() as unknown as UserWithBasicRelations[];
  }

  async getOneUserByUniqueWithAllLinks(where: Prisma.UserWhereUniqueInput): Promise<UserWithRelations | null> {
    const filter = uniqueFilter(where);
    const db = await this.prisma.getPrisma8();
    const user = await withAllLinks(db.orm.public.User)
      .where((row) => and(...userFilters(row, filter)))
      .first();
    return user as unknown as UserWithRelations | null;
  }

  async getOneUserByUniqueWithBasicLinks(where: Prisma.UserWhereUniqueInput): Promise<UserWithBasicRelations | null> {
    const filter = uniqueFilter(where);
    const db = await this.prisma.getPrisma8();
    return await withBasicLinks(db.orm.public.User)
      .include('Followings', (followings) => followings.include('user'))
      .where((row) => and(...userFilters(row, filter)))
      .first() as UserWithBasicRelations | null;
  }

  async findUsersWithParams(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.UserWhereUniqueInput;
    where?: Prisma.UserWhereInput;
    orderBy?: Prisma.UserMaxOrderByAggregateInput;
    select?: Prisma.UserSelect;
    include?: Prisma.UserInclude;
  }): Promise<User[]> {
    const { skip, take, cursor, where, orderBy, include } = params;
    const options = { skip, take, cursor, where, orderBy };
    const page = await this.userPage(options);
    if (!page) return [];
    const query = include
      ? modelIncludes('User', page.query as unknown as IncludeCollection, include) as unknown as typeof page.query
      : page.query;
    const users = await query.all() as User[];
    return page.reverse ? users.reverse() : users;
  }

  async getOneUserByUnique(where: Prisma.UserWhereUniqueInput): Promise<User | null> {
    const db = await this.prisma.getPrisma8();
    return await db.orm.public.User.where((row) => and(...userFilters(row, uniqueFilter(where)))).first() as User | null;
  }

  async userStillActive(email: string): Promise<User | null> {
    const user = await this.getOneUserByUnique({ email });
    return user && user.isDeletedDT == null ? user : null;
  }

  async userExistActiveOrNot(email: string): Promise<boolean> {
    return (await this.getOneUserByUnique({ email })) !== null;
  }
}
