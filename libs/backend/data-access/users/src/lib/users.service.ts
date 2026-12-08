import { Address, Organization, Prisma, User, UserWithBasicRelations, UserWithRelations } from '@db/prisma';
import { atOrAfterCursor, createScalarFilters, PrismaClientService, scalarUpdateValue, toDate } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';

type UserCollection = Awaited<ReturnType<PrismaClientService['getPrisma8']>>['orm']['public']['User'];

const dateFields = ['createdAt', 'updatedAt', 'isDeletedDT', 'dateOfBirth', 'isValidated', 'isSuspended'] as const;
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
const { filters: userFilters, field: userField } = createScalarFilters(scalarFields);

// The public service still accepts Prisma 7 DTOs, including relation filters and nested writes.
// Keep those forms on the existing client until their Prisma 8 equivalents are mapped.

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

function supportsScalarFilter(where: object): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (value === undefined) return true;
    if (key === 'AND' || key === 'OR' || key === 'NOT') {
      return (Array.isArray(value) ? value : [value]).every(supportsScalarFilter);
    }
    return Object.prototype.hasOwnProperty.call(scalarFields, key);
  });
}

function supportsUserList({ where, cursor, orderBy }: UserListOptions): boolean {
  return (!where || supportsScalarFilter(where)) && (!cursor || supportsScalarFilter(cursor)) &&
    Object.entries(orderBy ?? {}).every(([key, value]) =>
      value === undefined || Object.prototype.hasOwnProperty.call(scalarFields, key));
}

function uniqueFilter(where: Prisma.UserWhereUniqueInput) {
  if (typeof where.id !== 'string' && typeof where.email !== 'string') {
    throw new BadRequestException('A user ID or email is required');
  }
  return where;
}

function isSingleOperation(value: object, key: string): boolean {
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === key;
}

function normalizeFields(data: Prisma.UserCreateInput | Prisma.UserUpdateInput, update: boolean) {
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (Object.prototype.hasOwnProperty.call(scalarFields, key)) {
      if (update && value && typeof value === 'object' && !(value instanceof Date) && !('set' in value)) {
        return null;
      }
      values[key] = update ? scalarUpdateValue(value) : value;
    } else if (['Roles', 'Permissions'].includes(key)) {
      if (!Array.isArray(value) && (!value || typeof value !== 'object' || !('set' in value))) return null;
      values[key] = Array.isArray(value) ? value : value.set;
    } else if (key === 'social' || key === 'preference') {
      if (value instanceof Prisma.NullTypes.JsonNull || value instanceof Prisma.NullTypes.DbNull) return null;
      values[key] = value;
    } else if (key !== 'Address' && key !== 'Language' && key !== 'manager') {
      return null;
    }
  }

  for (const [relation, field] of [['Language', 'languageId'], ['manager', 'managerId']] as const) {
    const input = data[relation];
    if (!input) continue;
    const type = scalarFields[field];
    const connect = input.connect;
    if (connect && isSingleOperation(input, 'connect') && isSingleOperation(connect, 'id') &&
        typeof connect.id === type && values[field] === undefined) {
      values[field] = connect.id;
    } else {
      return null;
    }
  }

  for (const key of dateFields) {
    if (typeof values[key] === 'string') values[key] = toDate(values[key]);
  }
  return values;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaClientService) {}

  async user(where: Prisma.UserWhereUniqueInput): Promise<User | null> {
    return this.getOneUserByUnique(where);
  }

  async users(options: UserListOptions): Promise<UserWithBasicRelations[]> {
    if (!supportsUserList(options)) {
      return this.prisma.user.findMany({
        ...options,
        include: {
          Address: true,
          Orgs: true,
          Followers: { include: { follower: true } },
          Followings: { include: { user: true } },
        },
      });
    }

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
    const fields = normalizeFields(data, false);
    if (!fields || (data.Address && (!data.Address.create || !isSingleOperation(data.Address, 'create')))) {
      return this.prisma.user.create({ data });
    }
    const db = await this.prisma.getPrisma8();
    const addresses = data.Address?.create;
    if (!addresses) return await db.orm.public.User.create({ ...fields, email: data.email }) as User;

    const rows = Array.isArray(addresses) ? addresses : [addresses];
    return await db.orm.public.User.create({
      ...fields,
      email: data.email,
      Address: (address) => address.create(rows.map(({ createdAt, updatedAt, ...row }) => ({
        ...row,
        createdAt: toDate(createdAt) ?? undefined,
        updatedAt: toDate(updatedAt) ?? undefined,
      }))),
    }) as User;
  }

  async updateUser({ where, data }: { where: Prisma.UserWhereUniqueInput; data: Prisma.UserUpdateInput }): Promise<User> {
    const fields = normalizeFields(data, true);
    if (!fields || !supportsScalarFilter(where) || data.Address) {
      return this.prisma.user.update({ where, data });
    }
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User
      .where((row) => and(...userFilters(row, uniqueFilter(where))))
      .update({ ...fields, updatedAt: (fields['updatedAt'] as Date | undefined) ?? new Date() });
    if (!user) throw new NotFoundException('User not found');
    return user as User;
  }

  async deleteUser(where: Prisma.UserWhereUniqueInput): Promise<User> {
    if (!supportsScalarFilter(where)) return this.prisma.user.delete({ where });
    const db = await this.prisma.getPrisma8();
    const user = await db.orm.public.User.where((row) => and(...userFilters(row, uniqueFilter(where)))).delete();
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
    const filter = await this.resolveUniqueFilter(where);
    if (!filter) return null;
    const db = await this.prisma.getPrisma8();
    const user = await withAllLinks(db.orm.public.User)
      .where((row) => and(...userFilters(row, filter)))
      .first();
    return user as unknown as UserWithRelations | null;
  }

  async getOneUserByUniqueWithBasicLinks(where: Prisma.UserWhereUniqueInput): Promise<UserWithBasicRelations | null> {
    const filter = await this.resolveUniqueFilter(where);
    if (!filter) return null;
    const db = await this.prisma.getPrisma8();
    return await withBasicLinks(db.orm.public.User)
      .include('Followings', (followings) => followings.include('user'))
      .where((row) => and(...userFilters(row, filter)))
      .first() as UserWithBasicRelations | null;
  }

  private async resolveUniqueFilter(where: Prisma.UserWhereUniqueInput): Promise<Prisma.UserWhereUniqueInput | null> {
    if (supportsScalarFilter(where)) return uniqueFilter(where);
    return this.prisma.user.findUnique({ where, select: { id: true } });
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
    if (include || !supportsUserList(options)) {
      return this.prisma.user.findMany({ ...options, include });
    }

    const page = await this.userPage(options);
    if (!page) return [];
    const users = await page.query.all() as User[];
    return page.reverse ? users.reverse() : users;
  }

  async getOneUserByUnique(where: Prisma.UserWhereUniqueInput): Promise<User | null> {
    if (!supportsScalarFilter(where)) return this.prisma.user.findUnique({ where });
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
