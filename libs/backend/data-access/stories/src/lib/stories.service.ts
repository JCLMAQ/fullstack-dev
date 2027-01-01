import { Prisma, Story } from '@db/prisma';
import { createData, PrismaClientService, readPage, updateRow } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

// Helper function for type-safe error handling
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class StoriesService {
  constructor(private readonly prisma: PrismaClientService) {}

  // Create a new story
  async create(data: Prisma.StoryCreateInput): Promise<Story> {
    try {
      return await this.prisma.db.orm.public.Story
        .include('user')
        .create(createData('Story', data));
    } catch (error) {
      throw new Error(`Failed to create story: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find all stories with optional filtering and pagination
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.StoryWhereUniqueInput;
    where?: Prisma.StoryWhereInput;
    orderBy?: Prisma.StoryOrderByWithRelationInput;
  }): Promise<Story[]> {
    try {
      const { skip, take, cursor, where, orderBy } = params;
      return await readPage(this.prisma.db, 'Story', {
        skip,
        take,
        cursor,
        where: {
          ...where,
          isDeleted: 0, // Always exclude deleted stories by default
        },
        orderBy: orderBy || { numSeq: 'desc' },
      }, (query) => query.include('user').all());
    } catch (error) {
      throw new Error(`Failed to fetch stories: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find a single story by ID
  async findOne(id: string): Promise<Story> {
    try {
      const db = this.prisma.db;
      const story =
        (await db.orm.public.Story.where({
          id,
          isDeleted: 0,
        })
          .include('user')
          .first()) ?? null;

      if (!story) {
        throw new Error(`Story with ID ${id} not found`);
      }

      return story;
    } catch (error) {
      throw new Error(`Failed to fetch story: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update a story
  async update(id: string, data: Prisma.StoryUpdateInput): Promise<Story> {
    try {
      return await updateRow(this.prisma.db, 'Story', { id, isDeleted: 0 }, { ...data, updatedAt: new Date() },
        (query, values) => query
          .include('user')
          .updateFirst(values),
        `Story with ID ${id} not found`,
      );
    } catch (error) {
      throw new Error(`Failed to update story: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Soft delete a story
  async remove(id: string): Promise<Story> {
    try {
      const updated = await this.prisma.db.orm.public.Story.where({ id, isDeleted: 0 })
        .include('user')
        .updateFirst({ isDeleted: 1, isDeletedDT: new Date(), updatedAt: new Date() });
      if (!updated) throw new Error(`Story with ID ${id} not found`);
      return updated;
    } catch (error) {
      throw new Error(`Failed to delete story: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find stories by user ID
  async findByUser(userId: string): Promise<Story[]> {
    try {
      return await this.findAll({
        where: { user_id: userId },
        orderBy: { numSeq: 'desc' },
      });
    } catch (error) {
      throw new Error(`Failed to fetch stories for user: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find stories by publication status
  async findByPublished(published: boolean): Promise<Story[]> {
    try {
      return await this.findAll({
        where: { published },
      });
    } catch (error) {
      throw new Error(`Failed to fetch stories by published status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find public stories
  async findPublicStories(): Promise<Story[]> {
    try {
      return await this.findAll({
        where: {
          isPublic: true,
          published: true,
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch public stories: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Search stories by caption content
  async searchStories(searchTerm: string): Promise<Story[]> {
    try {
      return await this.findAll({
        where: {
          caption: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      });
    } catch (error) {
      throw new Error(`Failed to search stories: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get stories ordered by creation date
  async findStoriesByCreationDate(ascending = false): Promise<Story[]> {
    try {
      return await this.findAll({
        orderBy: {
          createdAt: ascending ? 'asc' : 'desc',
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch stories by creation date: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get stories with sequence range
  async findStoriesBySequenceRange(minSeq: number, maxSeq: number): Promise<Story[]> {
    try {
      return await this.findAll({
        where: {
          numSeq: {
            gte: minSeq,
            lte: maxSeq,
          },
        },
        orderBy: { numSeq: 'asc' },
      });
    } catch (error) {
      throw new Error(`Failed to fetch stories by sequence range: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update story publication status
  async updatePublicationStatus(id: string, published: boolean): Promise<Story> {
    try {
      return await this.update(id, {
        published,
      });
    } catch (error) {
      throw new Error(`Failed to update story publication status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update story visibility
  async updateVisibility(id: string, isPublic: boolean): Promise<Story> {
    try {
      return await this.update(id, {
        isPublic,
      });
    } catch (error) {
      throw new Error(`Failed to update story visibility: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get recent stories (last N stories)
  async findRecentStories(limit = 10): Promise<Story[]> {
    try {
      return await this.findAll({
        take: limit,
        orderBy: { createdAt: 'desc' },
        where: {
          published: true,
          isPublic: true,
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch recent stories: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get stories count by user
  async getStoriesCountByUser(userId: string): Promise<number> {
    try {
      const db = this.prisma.db;
      return await (
        await db.orm.public.Story.where({
          user_id: userId,
          isDeleted: 0,
        }).aggregate((row) => ({ total: row.count() }))
      ).total;
    } catch (error) {
      throw new Error(`Failed to count stories for user: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update story caption
  async updateCaption(id: string, caption: string): Promise<Story> {
    try {
      return await this.update(id, {
        caption,
      });
    } catch (error) {
      throw new Error(`Failed to update story caption: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get stories by date range
  async findStoriesByDateRange(startDate: Date, endDate: Date): Promise<Story[]> {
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
      throw new Error(`Failed to fetch stories by date range: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
