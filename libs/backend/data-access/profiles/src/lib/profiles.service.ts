import { Prisma, Profile } from '@db/prisma';
import { createData, PrismaClientService, readPage, updateRow } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

// Helper function for type-safe error handling
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaClientService) {}

  // Create a new profile
  async create(data: Prisma.ProfileCreateInput): Promise<Profile> {
    try {
      return await this.prisma.db.orm.public.Profile
        .include('Users')
        .create(createData('Profile', data));
    } catch (error) {
      throw new Error(`Failed to create profile: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find all profiles with optional filtering and pagination
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.ProfileWhereUniqueInput;
    where?: Prisma.ProfileWhereInput;
    orderBy?: Prisma.ProfileOrderByWithRelationInput;
  }): Promise<Profile[]> {
    try {
      const { skip, take, cursor, where, orderBy } = params;
      return await readPage(this.prisma.db, 'Profile', {
        skip,
        take,
        cursor,
        where: {
          ...where,
          isDeleted: 0, // Always exclude deleted profiles by default
        },
        orderBy: orderBy || { orderProfile: 'asc' },
      }, (query) => query.include('Users').all());
    } catch (error) {
      throw new Error(`Failed to fetch profiles: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find a single profile by ID
  async findOne(id: number): Promise<Profile> {
    try {
      const db = this.prisma.db;
      const profile =
        (await db.orm.public.Profile.where({
          id,
          isDeleted: 0,
        })
          .include('Users')
          .first()) ?? null;

      if (!profile) {
        throw new Error(`Profile with ID ${id} not found`);
      }

      return profile;
    } catch (error) {
      throw new Error(`Failed to fetch profile: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update a profile
  async update(id: number, data: Prisma.ProfileUpdateInput): Promise<Profile> {
    try {
      return await updateRow(this.prisma.db, 'Profile', { id, isDeleted: 0 }, { ...data, updatedAt: new Date() },
        (query, values) => query
          .include('Users')
          .updateFirst(values),
        `Profile with ID ${id} not found`,
      );
    } catch (error) {
      throw new Error(`Failed to update profile: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Soft delete a profile
  async remove(id: number): Promise<Profile> {
    try {
      const updated = await this.prisma.db.orm.public.Profile.where({ id, isDeleted: 0 })
        .include('Users')
        .updateFirst({ isDeleted: 1, isDeletedDT: new Date(), updatedAt: new Date() });
      if (!updated) throw new Error(`Profile with ID ${id} not found`);
      return updated;
    } catch (error) {
      throw new Error(`Failed to delete profile: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find profiles by publication status
  async findByPublished(published: boolean): Promise<Profile[]> {
    try {
      return await this.findAll({
        where: { published },
      });
    } catch (error) {
      throw new Error(`Failed to fetch profiles by published status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find public profiles
  async findPublicProfiles(): Promise<Profile[]> {
    try {
      return await this.findAll({
        where: {
          isPublic: true,
          published: true,
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch public profiles: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Search profiles by bio content
  async searchProfiles(searchTerm: string): Promise<Profile[]> {
    try {
      return await this.findAll({
        where: {
          bio: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      });
    } catch (error) {
      throw new Error(`Failed to search profiles: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update profile order
  async updateProfileOrder(id: number, newOrder: number): Promise<Profile> {
    try {
      return await this.update(id, {
        orderProfile: newOrder,
      });
    } catch (error) {
      throw new Error(`Failed to update profile order: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get profiles ordered by creation date
  async findProfilesByCreationDate(ascending = true): Promise<Profile[]> {
    try {
      return await this.findAll({
        orderBy: {
          createdAt: ascending ? 'asc' : 'desc',
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch profiles by creation date: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get profiles with users count
  async findProfilesWithUsersCount(): Promise<(Profile & { _count: { Users: number } })[]> {
    try {
      const profiles = await this.prisma.db.orm.public.Profile
        .where({ isDeleted: 0 })
        .include('Users', (users) => users.combine({ rows: users, count: users.count() }))
        .orderBy((row) => row.orderProfile.asc())
        .all();
      return profiles.map(({ Users, ...profile }) => ({
        ...profile, Users: Users.rows, _count: { Users: Users.count },
      }));
    } catch (error) {
      throw new Error(`Failed to fetch profiles with users count: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update profile publication status
  async updatePublicationStatus(id: number, published: boolean): Promise<Profile> {
    try {
      return await this.update(id, {
        published,
      });
    } catch (error) {
      throw new Error(`Failed to update profile publication status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update profile visibility
  async updateVisibility(id: number, isPublic: boolean): Promise<Profile> {
    try {
      return await this.update(id, {
        isPublic,
      });
    } catch (error) {
      throw new Error(`Failed to update profile visibility: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get profiles by order range
  async findProfilesByOrderRange(minOrder: number, maxOrder: number): Promise<Profile[]> {
    try {
      return await this.findAll({
        where: {
          orderProfile: {
            gte: minOrder,
            lte: maxOrder,
          },
        },
        orderBy: { orderProfile: 'asc' },
      });
    } catch (error) {
      throw new Error(`Failed to fetch profiles by order range: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
