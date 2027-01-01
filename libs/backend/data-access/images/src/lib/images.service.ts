import { Image } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import type { Prisma } from '@db/prisma';
import { Injectable } from '@nestjs/common';
import { or, orderByField } from '@prisma/orm-postgres/orm-client';
import { unlink } from 'fs/promises';
import { join } from 'path';

export interface ImageCreateData {
  filename: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  width?: number;
  height?: number;
  storageType?: string;
  storagePath?: string;
  storageUrl?: string;
  bucketName?: string;
  thumbnailUrl?: string;
  variants?: Record<string, unknown>;
  tags?: string[];
  altText?: string;
  description?: string;
  sequence?: number;
  isPublic?: boolean;
  uploadedById: string;
  associatedId?: string;
  associationType?: string;
  orgId?: string;
  postId?: string;
  storyId?: string;
  profileUserId?: string;
}

export interface ImageSearchOptions {
  uploadedById?: string;
  associatedId?: string;
  associationType?: string;
  orgId?: string;
  postId?: string;
  storyId?: string;
  profileUserId?: string;
  mimeType?: string;
  tags?: string[];
  isPublic?: boolean;
  storageType?: string;
  createdAfter?: Date;
  createdBefore?: Date;
}

export interface ImageBulkUpdateData {
  ids: string[];
  updates: Partial<Omit<Image, 'id' | 'numSeq' | 'createdAt' | 'updatedAt' | 'uploadedById'>>;
}

export interface ImageAnalyticsResult {
  totalImages: number;
  totalSize: number;
  averageSize: number;
  mimeTypeDistribution: Record<string, number>;
  storageTypeDistribution: Record<string, number>;
  uploaderDistribution: Record<string, number>;
  monthlyUploads: Array<{ month: string; count: number; totalSize: number }>;
}

interface MonthlyStatResult {
  month: string;
  count: bigint;
  totalSize: bigint;
}

function normalizeImage<T extends { tags: readonly (string | null)[] | null; variants: unknown }>(image: T) {
  const { tags, variants, ...fields } = image;
  return { ...fields, tags: tags?.filter((tag) => tag !== null) ?? [], variants: variants as Image['variants'] };
}

@Injectable()
export class ImagesService {
  constructor(private readonly prisma: PrismaClientService) {}

  // Core CRUD Operations
  async createImage(data: ImageCreateData): Promise<Image> {
    const db = this.prisma.db;
    // Vérifier si l'uploadedById est un ID système générique ou s'il correspond à un utilisateur existant
    const isGenericId = !data.uploadedById || ['system', 'anonymous', 'unknown'].includes(data.uploadedById);

    // Si c'est un ID générique, vérifier s'il existe un utilisateur système, sinon ne pas connecter
    let uploadedById: string | undefined;
    if (!isGenericId) {
      try {
        const userExists =
          (await db.orm.public.User.where({ id: data.uploadedById }).select('id').first()) ??
          null;
        if (userExists) {
          uploadedById = data.uploadedById;
        }
      } catch (error) {
        console.warn(`User ${data.uploadedById} not found, creating image without uploadedBy connection`);
      }
    }

    const image = await db.orm.public.Image.create({
      filename: data.filename,
      originalName: data.originalName,
      mimeType: data.mimeType,
      fileSize: data.fileSize,
      width: data.width,
      height: data.height,
      storageType: data.storageType || 'local',
      storagePath: data.storagePath,
      storageUrl: data.storageUrl,
      bucketName: data.bucketName,
      thumbnailUrl: data.thumbnailUrl,
      variants: data.variants && JSON.parse(JSON.stringify(data.variants)),
      tags: data.tags || [],
      altText: data.altText,
      description: data.description,
      sequence: data.sequence || 0,
      isPublic: data.isPublic ?? true,
      uploadedById,
      ...(data.associatedId && { associatedId: data.associatedId }),
      ...(data.associationType && { associationType: data.associationType }),
      orgId: data.orgId || undefined,
      postId: data.postId || undefined,
      storyId: data.storyId || undefined,
      profileUserId: data.profileUserId || undefined
    });
    return normalizeImage(image);
  }

  async findImageById(id: string): Promise<Image | null> {
    const db = this.prisma.db;
    const image = await db.orm.public.Image
      .where({ id })
      .include('uploadedBy', (relation) => relation.select('id', 'email', 'firstName', 'lastName'))
      .include('org', (relation) => relation.select('id', 'name'))
      .include('post', (relation) => relation.select('id', 'title'))
      .include('story', (relation) => relation.select('id', 'caption'))
      .include('profileUser', (relation) => relation.select('id', 'email', 'firstName', 'lastName'))
      .first();
    return image && normalizeImage(image);
  }

  async findImageByFilename(filename: string): Promise<Pick<Image, 'id' | 'filename' | 'isPublic' | 'uploadedById'> | null> {
    const db = this.prisma.db;
    return (
      (await db.orm.public.Image.where({
        filename,
        isDeleted: 0,
      })
        .select('id', 'filename', 'isPublic', 'uploadedById')
        .first()) ?? null
    );
  }

  async findImages(
    options: ImageSearchOptions = {},
    pagination?: { skip?: number; take?: number; orderBy?: Prisma.ImageOrderByWithRelationInput }
  ): Promise<Image[]> {
    const db = this.prisma.db;
    const images = db.orm.public.Image;
    let query = images.where({ isDeleted: 0 })
      .with((q) => options.uploadedById && q.where({ uploadedById: options.uploadedById }))
      .with((q) => options.associatedId && q.where({ associatedId: options.associatedId }))
      .with((q) => options.associationType && q.where({ associationType: options.associationType }))
      .with((q) => options.orgId && q.where({ orgId: options.orgId }))
      .with((q) => options.postId && q.where({ postId: options.postId }))
      .with((q) => options.storyId && q.where({ storyId: options.storyId }))
      .with((q) => options.profileUserId && q.where({ profileUserId: options.profileUserId }))
      .with((q) => options.mimeType && q.where({ mimeType: options.mimeType }))
      .with((q) => options.isPublic !== undefined && q.where({ isPublic: options.isPublic }))
      .with((q) => options.storageType && q.where({ storageType: options.storageType }));

    const { createdAfter, createdBefore, tags } = options;
    if (createdAfter) query = query.where((row) => row.createdAt.gte(createdAfter));
    if (createdBefore) query = query.where((row) => row.createdAt.lte(createdBefore));
    if (tags?.length) {
      query = query.where((row, { fns }) => fns.raw`
        ${row.tags} && ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(tags)}::jsonb))
      `.returns('pg/bool@1'));
    }

    const orderBy = pagination?.orderBy ?? { createdAt: 'desc' };
    const reverse = (pagination?.take ?? 0) < 0;
    for (const [field, order] of Object.entries(orderBy)) {
      if (order !== 'asc' && order !== 'desc') {
        throw new Error(`Invalid image sort order for ${field}`);
      }
      const direction = reverse ? (order === 'asc' ? 'desc' : 'asc') : order;
      if (field === 'published' || field === 'isPublic' || field === 'isProcessed') {
        query = query.orderBy((row, { fns }) => {
          const value = fns.raw`CAST(${row[field]} AS integer)`.returns('pg/int4@1');
          return direction === 'asc' ? value.asc() : value.desc();
        });
      } else if (field === 'tags') {
        query = query.orderBy((row, { fns }) => {
          const value = fns.raw`${row.tags}`.returns('pg/text@1');
          return direction === 'asc' ? value.asc() : value.desc();
        });
      } else {
        query = query.orderBy(orderByField(images, field, direction, [
          'id', 'numSeq', 'createdAt', 'updatedAt', 'isDeleted', 'isDeletedDT', 'filename',
          'originalName', 'mimeType', 'fileSize', 'width', 'height', 'storageType', 'storagePath',
          'storageUrl', 'bucketName', 'thumbnailUrl', 'altText', 'description', 'sequence',
          'uploadedById', 'associatedId', 'associationType', 'orgId', 'postId', 'storyId', 'profileUserId',
        ]));
      }
    }

    let page = query
      .include('uploadedBy', (user) => user.select('id', 'email', 'firstName', 'lastName'))
      .include('org', (org) => org.select('id', 'name'))
      .include('post', (post) => post.select('id', 'title'))
      .include('story', (story) => story.select('id', 'caption'));
    if (pagination?.skip !== undefined) page = page.offset(pagination.skip);
    if (pagination?.take !== undefined) page = page.limit(Math.abs(pagination.take));
    const rows = await page.all();
    return (reverse ? rows.reverse() : rows).map(normalizeImage);
  }

  private cleanUpdateData(data: Partial<Omit<Image, 'id' | 'numSeq' | 'createdAt' | 'updatedAt' | 'uploadedById'>>) {
    const cleaned: Record<string, unknown> = { ...data };

    // Convert null values to undefined for Prisma compatibility
    Object.keys(cleaned).forEach(key => {
      if (cleaned[key] === null) {
        cleaned[key] = undefined;
      }
    });

    return cleaned;
  }

  async updateImage(
    id: string,
    data: Partial<Omit<Image, 'id' | 'numSeq' | 'createdAt' | 'updatedAt' | 'uploadedById'>>
  ): Promise<Image> {
    try {
      const cleanedData = this.cleanUpdateData(data);
      const db = this.prisma.db;
      const image = await db.orm.public.Image.where({ id })
        .updateFirst({ ...cleanedData, updatedAt: new Date() });
      if (!image) throw new Error(`Image with ID ${id} not found`);
      return normalizeImage(image);
    } catch {
      throw new Error(`Image with ID ${id} not found`);
    }
  }

  async deleteImage(id: string, softDelete = true): Promise<Image> {
    if (softDelete) {
      return this.updateImage(id, {
        isDeleted: 1,
        isDeletedDT: new Date()
      });
    } else {
      try {
        // Récupérer l'image avant de la supprimer pour obtenir le chemin du fichier
        const db = this.prisma.db;
        const image = await db.orm.public.Image.where({ id }).select('storagePath', 'thumbnailUrl').first();

        if (!image) {
          throw new Error(`Image with ID ${id} not found`);
        }

        // Supprimer le fichier physique
        await this.deletePhysicalFile(image);

        // Supprimer l'entrée de la base de données
        const deleted = await db.orm.public.Image.where({ id }).deleteFirst();
        if (!deleted) throw new Error(`Image with ID ${id} not found`);
        return normalizeImage(deleted);
      } catch (error) {
        throw new Error(`Failed to delete image: ${error instanceof Error ? error.message : 'Unknown error'}`, { cause: error });
      }
    }
  }

  private async deletePhysicalFile(image: Pick<Image, 'storagePath' | 'thumbnailUrl'>): Promise<void> {
    try {
      if (image.storagePath) {
        // Le storagePath peut être soit un chemin absolu complet, soit un chemin relatif
        // Vérifier si c'est un chemin absolu (commence par / ou contient déjà process.cwd())
        let filePath = image.storagePath;

        // Si ce n'est pas un chemin absolu, le construire
        if (!filePath.startsWith('/') && !filePath.includes(process.cwd())) {
          filePath = join(process.cwd(), filePath);
        }

        // Supprimer le fichier principal
        try {
          await unlink(filePath);
          console.log(`✅ Fichier supprimé: ${filePath}`);
        } catch (error) {
          console.warn(`⚠️ Impossible de supprimer le fichier: ${filePath}`, error);
        }

        // Supprimer la miniature si elle existe
        if (image.thumbnailUrl) {
          // Convertir l'URL en chemin de fichier
          // thumbnailUrl est généralement comme '/uploads/images/2024/12/filename.jpg'
          const thumbnailRelativePath = image.thumbnailUrl.startsWith('/')
            ? image.thumbnailUrl.slice(1)
            : image.thumbnailUrl;
          const thumbnailPath = join(process.cwd(), thumbnailRelativePath);

          try {
            await unlink(thumbnailPath);
            console.log(`✅ Miniature supprimée: ${thumbnailPath}`);
          } catch (error) {
            console.warn(`⚠️ Impossible de supprimer la miniature: ${thumbnailPath}`, error);
          }
        }
      } else {
        console.warn('⚠️ Image sans storagePath, impossible de supprimer le fichier physique');
      }
    } catch (error) {
      console.error('❌ Erreur lors de la suppression du fichier physique:', error);
      // Ne pas propager l'erreur pour ne pas bloquer la suppression en base
    }
  }

  // Bulk Operations
  async bulkUpdateImages(data: ImageBulkUpdateData): Promise<{ count: number }> {
    if (!data.ids.length) return { count: 0 };
    const cleanedUpdates = this.cleanUpdateData(data.updates);
    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 0 })
      .where((row) => row.id.in(data.ids))
      .updateAndCount({ ...cleanedUpdates, updatedAt: new Date() });
    return { count };
  }

  async bulkDeleteImages(ids: string[], softDelete = true): Promise<{ count: number }> {
    if (!ids.length) return { count: 0 };
    const db = this.prisma.db;
    if (softDelete) {
      const count = await db.orm.public.Image.where({ isDeleted: 0 })
        .where((image) => image.id.in(ids))
        .updateAndCount({
          isDeleted: 1,
          isDeletedDT: new Date(),
          updatedAt: new Date(),
        });

      return { count };
    } else {
      // Récupérer toutes les images avant de les supprimer
      const images = await db.orm.public.Image
        .where((row) => row.id.in(ids))
        .all();

      // Supprimer les fichiers physiques
      for (const image of images) {
        await this.deletePhysicalFile(image);
      }

      // Supprimer les entrées de la base de données
      const count = await db.orm.public.Image.where((image) =>
        image.id.in(ids),
      ).deleteAndCount();

      return { count };
    }
  }

  // Association Management
  async associateWithPost(imageIds: string[], postId: string): Promise<{ count: number }> {
    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 0 })
      .where((image) => image.id.in(imageIds))
      .updateAndCount({
        postId,
        associatedId: postId,
        associationType: 'post',
        updatedAt: new Date(),
      });

    return { count };
  }

  async associateWithUser(imageIds: string[], userId: string, asProfile = false): Promise<{ count: number }> {
    const updateData = asProfile
      ? {
          profileUserId: userId,
          associatedId: userId,
          associationType: 'user_profile'
        }
      : {
          associatedId: userId,
          associationType: 'user'
        };

    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 0 })
      .where((image) => image.id.in(imageIds))
      .updateAndCount({
        ...updateData,
        updatedAt: new Date(),
      });

    return { count };
  }

  async associateWithOrganization(imageIds: string[], orgId: string): Promise<{ count: number }> {
    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 0 })
      .where((image) => image.id.in(imageIds))
      .updateAndCount({
        orgId,
        associatedId: orgId,
        associationType: 'organization',
        updatedAt: new Date(),
      });

    return { count };
  }

  async associateWithStory(imageIds: string[], storyId: string): Promise<{ count: number }> {
    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 0 })
      .where((image) => image.id.in(imageIds))
      .updateAndCount({
        storyId,
        associatedId: storyId,
        associationType: 'story',
        updatedAt: new Date(),
      });

    return { count };
  }

  // Tagging and Metadata Management
  async addTagsToImages(imageIds: string[], newTags: string[]): Promise<{ count: number }> {
    return this.updateImageTags(imageIds, (current) => [...new Set([...current, ...newTags])]);
  }

  async removeTagsFromImages(imageIds: string[], tagsToRemove: string[]): Promise<{ count: number }> {
    const removed = new Set(tagsToRemove);
    return this.updateImageTags(imageIds, (current) => current.filter((tag) => !removed.has(tag)));
  }

  private async updateImageTags(
    imageIds: string[],
    update: (tags: string[]) => string[],
  ): Promise<{ count: number }> {
    const db = this.prisma.db;
    let count = 0;
    for (const id of imageIds) {
      count += await db.transaction(async (tx) => {
        const images = tx.orm.public.Image.where({ id });
        const image = await images.select('tags').forNoKeyUpdate().first();
        if (!image) return 0;
        const tags = image.tags?.filter((tag) => tag !== null) ?? [];
        return images.updateAndCount({ tags: update(tags), updatedAt: new Date() });
      });
    }
    return { count };
  }

  async updateImageMetadata(
    imageId: string,
    metadata: {
      altText?: string;
      description?: string;
      tags?: string[];
    }
  ): Promise<Image> {
    return this.updateImage(imageId, metadata);
  }

  // Analytics and Statistics
  async getImageAnalytics(filters?: ImageSearchOptions): Promise<ImageAnalyticsResult> {
    const db = this.prisma.db;
    let images = db.orm.public.Image.where({ isDeleted: 0 })
      .with((q) => filters?.uploadedById && q.where({ uploadedById: filters.uploadedById }))
      .with((q) => filters?.orgId && q.where({ orgId: filters.orgId }))
      .with((q) => filters?.associationType && q.where({ associationType: filters.associationType }));
    if (filters?.createdAfter) {
      const { createdAfter } = filters;
      images = images.where((row) => row.createdAt.gte(createdAfter));
    }
    if (filters?.createdBefore) {
      const { createdBefore } = filters;
      images = images.where((row) => row.createdAt.lte(createdBefore));
    }

    const [totalStats, mimeTypeStats, storageTypeStats, uploaderStats] = await Promise.all([
      images.aggregate((row) => ({ count: row.count(), total: row.sum('fileSize'), average: row.avg('fileSize') })),
      images.groupBy('mimeType').aggregate((row) => ({ count: row.count() })),
      images.groupBy('storageType').aggregate((row) => ({ count: row.count() })),
      images.groupBy('uploadedById').aggregate((row) => ({ count: row.count() })),
    ]);

    const createdAfter = filters?.createdAfter?.toISOString() ?? '';
    const createdBefore = filters?.createdBefore?.toISOString() ?? '';
    const monthlyStats = await db.query(db.raw.sql`
      SELECT
        TO_CHAR("createdAt", 'YYYY-MM') AS month,
        COUNT(*) AS count,
        SUM("fileSize") AS "totalSize"
      FROM "public"."Image"
      WHERE "isDeleted" = 0
        AND (NULLIF(${createdAfter}, '')::timestamp IS NULL OR "createdAt" >= NULLIF(${createdAfter}, '')::timestamp)
        AND (NULLIF(${createdBefore}, '')::timestamp IS NULL OR "createdAt" <= NULLIF(${createdBefore}, '')::timestamp)
      GROUP BY TO_CHAR("createdAt", 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 12
    `.returnsRow({
      month: 'pg/text@1',
      count: 'pg/int8@1',
      totalSize: 'pg/int8@1',
    }).build());

    return {
      totalImages: totalStats.count,
      totalSize: totalStats.total ?? 0,
      averageSize: totalStats.average ?? 0,
      mimeTypeDistribution: Object.fromEntries(mimeTypeStats.map((row) => [row.mimeType, row.count])),
      storageTypeDistribution: Object.fromEntries(storageTypeStats.map((row) => [String(row.storageType), row.storageType === null ? 0 : row.count])),
      uploaderDistribution: Object.fromEntries(uploaderStats.map((row) => [String(row.uploadedById), row.uploadedById === null ? 0 : row.count])),
      monthlyUploads: monthlyStats.map((stat: MonthlyStatResult) => ({
        month: stat.month,
        count: Number(stat.count),
        totalSize: Number(stat.totalSize)
      }))
    };
  }

  // Search and Filtering
  async searchImages(
    query: string,
    options: ImageSearchOptions = {},
    pagination?: { skip?: number; take?: number }
  ): Promise<Image[]> {
    const db = this.prisma.db;
    const pattern = `%${query}%`;
    const images = db.orm.public.Image.where({ isDeleted: 0 })
      .with((q) => options.uploadedById && q.where({ uploadedById: options.uploadedById }))
      .with((q) => options.orgId && q.where({ orgId: options.orgId }))
      .with((q) => options.mimeType && q.where({ mimeType: options.mimeType }))
      .with((q) => options.isPublic !== undefined && q.where({ isPublic: options.isPublic }))
      .where((row, { fns }) => or(
        row.originalName.ilike(pattern),
        row.filename.ilike(pattern),
        row.altText.ilike(pattern),
        row.description.ilike(pattern),
        fns.raw`${query} = ANY(${row.tags})`.returns('pg/bool@1'),
      ));
    const reverse = (pagination?.take ?? 0) < 0;
    let page = images.orderBy((row) => reverse ? row.createdAt.asc() : row.createdAt.desc())
      .include('uploadedBy', (user) => user.select('id', 'email', 'firstName', 'lastName'))
      .include('org', (org) => org.select('id', 'name'));
    if (pagination?.skip !== undefined) page = page.offset(pagination.skip);
    if (pagination?.take !== undefined) page = page.limit(Math.abs(pagination.take));
    const rows = await page.all();
    return (reverse ? rows.reverse() : rows).map(normalizeImage);
  }

  async getImagesByTags(
    tags: string[],
    options: ImageSearchOptions = {},
    pagination?: { skip?: number; take?: number },
  ): Promise<Image[]> {
    if (!tags.length) return [];

    const db = this.prisma.db;
    const reverse = (pagination?.take ?? 0) < 0;
    let page = db.orm.public.Image.where({ isDeleted: 0 })
      .with((q) => options.uploadedById && q.where({ uploadedById: options.uploadedById }))
      .with((q) => options.orgId && q.where({ orgId: options.orgId }))
      .with((q) => options.isPublic !== undefined && q.where({ isPublic: options.isPublic }))
      .where((row, { fns }) => fns.raw`
        ${row.tags} && ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(tags)}::jsonb))
      `.returns('pg/bool@1'))
      .orderBy((row) => reverse ? row.createdAt.asc() : row.createdAt.desc())
      .include('uploadedBy', (user) => user.select('id', 'email', 'firstName', 'lastName'));
    if (pagination?.skip !== undefined) page = page.offset(pagination.skip);
    if (pagination?.take !== undefined) page = page.limit(Math.abs(pagination.take));
    const rows = await page.all();
    return (reverse ? rows.reverse() : rows).map(normalizeImage);
  }

  // Utility Methods
  async getUnusedImages(daysOld = 30): Promise<Image[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const db = this.prisma.db;
    const rows = await db.orm.public.Image.where({
      isDeleted: 0,
      postId: null,
      storyId: null,
      profileUserId: null,
      associatedId: null,
    })
      .where((row) => row.createdAt.lt(cutoffDate))
      .orderBy((row) => row.createdAt.asc())
      .all();
    return rows.map(normalizeImage);
  }

  async getDuplicateImages(): Promise<Array<{ originalName: string; fileSize: number; images: Image[] }>> {
    const db = this.prisma.db;
    const duplicates = await db.orm.public.Image.where({ isDeleted: 0 })
      .groupBy('originalName', 'fileSize')
      .having((group) => group.count().gt(1))
      .aggregate((group) => ({ count: group.count() }));

    const result = [];
    for (const duplicate of duplicates) {
      const images = await db.orm.public.Image
        .where({ originalName: duplicate.originalName, fileSize: duplicate.fileSize, isDeleted: 0 })
        .include('uploadedBy', (relation) => relation.select('id', 'email', 'firstName', 'lastName'))
        .all();

      result.push({
        originalName: duplicate.originalName,
        fileSize: duplicate.fileSize,
        images: images.map(normalizeImage)
      });
    }

    return result;
  }

  async getImageUsageStats(imageId: string): Promise<{
    usedInPosts: number;
    usedInStories: number;
    usedAsProfilePicture: number;
    totalUsage: number;
  }> {
    const db = this.prisma.db;
    const image =
      (await db.orm.public.Image.where({ id: imageId })
        .select('postId', 'storyId', 'profileUserId')
        .first()) ?? null;

    if (!image) {
      throw new Error(`Image with ID ${imageId} not found`);
    }

    return {
      usedInPosts: image.postId ? 1 : 0,
      usedInStories: image.storyId ? 1 : 0,
      usedAsProfilePicture: image.profileUserId ? 1 : 0,
      totalUsage: [image.postId, image.storyId, image.profileUserId].filter(Boolean).length
    };
  }

  // Recovery Operations
  async recoverDeletedImages(ids: string[]): Promise<{ count: number }> {
    const db = this.prisma.db;
    const count = await db.orm.public.Image.where({ isDeleted: 1 })
      .where((image) => image.id.in(ids))
      .updateAndCount({
        isDeleted: 0,
        isDeletedDT: null,
        updatedAt: new Date(),
      });

    return { count };
  }

  async getDeletedImages(pagination?: { skip?: number; take?: number }): Promise<Image[]> {
    const db = this.prisma.db;
    const reverse = (pagination?.take ?? 0) < 0;
    let page = db.orm.public.Image.where({ isDeleted: 1 })
      .orderBy((row) => reverse ? row.isDeletedDT.asc() : row.isDeletedDT.desc())
      .include('uploadedBy', (user) => user.select('id', 'email', 'firstName', 'lastName'));
    if (pagination?.skip !== undefined) page = page.offset(pagination.skip);
    if (pagination?.take !== undefined) page = page.limit(Math.abs(pagination.take));
    const rows = await page.all();
    return (reverse ? rows.reverse() : rows).map(normalizeImage);
  }

  async permanentlyDeleteOldImages(daysOld = 90): Promise<{ count: number }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    // Récupérer les images avant de les supprimer
    const db = this.prisma.db;
    const images = await db.orm.public.Image
      .where((row) => row.isDeleted.eq(1))
      .where((row) => row.isDeletedDT.lt(cutoffDate))
      .all();

    // Supprimer les fichiers physiques
    for (const image of images) {
      await this.deletePhysicalFile(image);
    }

    // Supprimer les entrées de la base de données
    const count = await db.orm.public.Image.where({ isDeleted: 1 })
      .where((row) => row.isDeletedDT.lt(cutoffDate))
      .deleteAndCount();
    return { count };
  }
}
