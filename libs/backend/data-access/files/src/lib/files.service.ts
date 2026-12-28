import type { File } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

export interface FileCreateDto {
  filename: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  extension?: string;
  encoding?: string;
  storageType?: string;
  storagePath?: string;
  storageUrl?: string;
  bucketName?: string;
  storageName?: string;
  category?: string;
  tags?: string[];
  description?: string;
  version?: string;
  isPublicDownload?: boolean;
  expiresAt?: Date;

  // Relations
  ownerId: string;
  uploadedById?: string;
  orgId?: string;
  postId?: string;
  storyId?: string;
  profileUserId?: string;
}

export interface FileUpdateDto {
  filename?: string;
  mimeType?: string;
  isPublicDownload?: boolean;
  processingStatus?: string;
  virusScanStatus?: string;
  tags?: string[];
  category?: string;
  description?: string;
  version?: string;
  ocrText?: string;
  downloadCount?: number;
  lastAccessedAt?: Date;
  expiresAt?: Date;
  storageType?: string;
  storagePath?: string;
  storageUrl?: string;
}

export interface FileSearchOptions {
  filename?: string;
  mimeType?: string;
  category?: string;
  tags?: string[];
  storageType?: string;
  processingStatus?: string;
  virusScanStatus?: string;
  ownerId?: string;
  orgId?: string;
  isPublicDownload?: boolean;
  minSize?: number;
  maxSize?: number;
  createdAfter?: Date;
  createdBefore?: Date;
}

function normalizeFile<T extends {
  binaryData: Uint8Array | null;
  tags: readonly (string | null)[] | null;
}>(file: T) {
  const { binaryData, tags, ...fields } = file;
  return {
    ...fields,
    binaryData: binaryData && new Uint8Array(binaryData),
    tags: tags?.filter((tag) => tag !== null) ?? [],
  };
}

@Injectable()
export class FilesService {
  constructor(private readonly prisma: PrismaClientService) {}

  async create(data: FileCreateDto): Promise<File> {
    try {
      const db = this.prisma.db;
      const file = await db.orm.public.File
        .include('owner', (owner) => owner.select('id', 'firstName', 'lastName', 'email'))
        .include('uploadedBy', (user) => user.select('id', 'firstName', 'lastName', 'email'))
        .include('org', (org) => org.select('id', 'name'))
        .include('post', (post) => post.select('id', 'title'))
        .include('story', (story) => story.select('id', 'caption'))
        .include('profileUser', (user) => user.select('id', 'firstName', 'lastName'))
        .create({
          filename: data.filename,
          originalName: data.originalName,
          mimeType: data.mimeType,
          fileSize: data.fileSize,
          extension: data.extension,
          encoding: data.encoding,
          storagePath: data.storagePath,
          storageUrl: data.storageUrl,
          bucketName: data.bucketName,
          storageName: data.storageName,
          category: data.category,
          description: data.description,
          expiresAt: data.expiresAt,
          ownerId: data.ownerId,
          storageType: data.storageType || 'local',
          tags: data.tags || [],
          version: data.version || '1.0',
          isPublicDownload: data.isPublicDownload ?? false,
          downloadCount: 0,
          uploadedById: data.uploadedById || undefined,
          orgId: data.orgId || undefined,
          postId: data.postId || undefined,
          storyId: data.storyId || undefined,
          profileUserId: data.profileUserId || undefined,
        });
      return normalizeFile(file);
    } catch (error) {
      throw new BadRequestException(`Failed to create file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async createBulk(files: FileCreateDto[]): Promise<File[]> {
    const results: File[] = [];
    for (const fileData of files) {
      const result = await this.create(fileData);
      results.push(result);
    }
    return results;
  }

  async findById(id: string): Promise<File | null> {
    const db = this.prisma.db;
    const file = await db.orm.public.File
      .where({ id, isDeleted: 0 })
      .include('owner', (owner) => owner.select('id', 'firstName', 'lastName', 'email'))
      .include('uploadedBy', (user) => user.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (org) => org.select('id', 'name'))
      .include('post', (post) => post.select('id', 'title'))
      .include('story', (story) => story.select('id', 'caption'))
      .include('profileUser', (user) => user.select('id', 'firstName', 'lastName'))
      .first();
    return file && normalizeFile(file);
  }

  async findAll(options: FileSearchOptions = {}): Promise<File[]> {
    const db = this.prisma.db;
    let files = db.orm.public.File.where({ isDeleted: 0 })
      .with((q) => options.mimeType && q.where({ mimeType: options.mimeType }))
      .with((q) => options.category && q.where({ category: options.category }))
      .with((q) => options.storageType && q.where({ storageType: options.storageType }))
      .with((q) => options.processingStatus && q.where({ processingStatus: options.processingStatus }))
      .with((q) => options.virusScanStatus && q.where({ virusScanStatus: options.virusScanStatus }))
      .with((q) => options.ownerId && q.where({ ownerId: options.ownerId }))
      .with((q) => options.orgId && q.where({ orgId: options.orgId }))
      .with((q) => options.isPublicDownload !== undefined && q.where({ isPublicDownload: options.isPublicDownload }));

    const { filename, tags, minSize, maxSize, createdAfter, createdBefore } = options;
    if (filename) files = files.where((row) => row.filename.ilike(`%${filename}%`));
    if (minSize) files = files.where((row) => row.fileSize.gte(minSize));
    if (maxSize) files = files.where((row) => row.fileSize.lte(maxSize));
    if (createdAfter) files = files.where((row) => row.createdAt.gte(createdAfter));
    if (createdBefore) files = files.where((row) => row.createdAt.lte(createdBefore));

    if (tags?.length) {
      files = files.where((row, { fns }) => fns.raw`
        ${row.tags} && ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(tags)}::jsonb))
      `.returns('pg/bool@1'));
    }

    const rows = await files
      .include('owner', (owner) => owner.select('id', 'firstName', 'lastName', 'email'))
      .include('uploadedBy', (user) => user.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (org) => org.select('id', 'name'))
      .orderBy((row) => row.createdAt.desc())
      .all();
    return rows.map(normalizeFile);
  }

  async update(id: string, data: FileUpdateDto): Promise<File> {
    const updateData: FileUpdateDto = {};
    if (data.filename !== undefined) updateData.filename = data.filename;
    if (data.mimeType !== undefined) updateData.mimeType = data.mimeType;
    if (data.isPublicDownload !== undefined) updateData.isPublicDownload = data.isPublicDownload;
    if (data.processingStatus !== undefined) updateData.processingStatus = data.processingStatus;
    if (data.virusScanStatus !== undefined) updateData.virusScanStatus = data.virusScanStatus;
    if (data.tags !== undefined) updateData.tags = data.tags;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.version !== undefined) updateData.version = data.version;
    if (data.ocrText !== undefined) updateData.ocrText = data.ocrText;
    if (data.downloadCount !== undefined) updateData.downloadCount = data.downloadCount;
    if (data.lastAccessedAt !== undefined) updateData.lastAccessedAt = data.lastAccessedAt;
    if (data.expiresAt !== undefined) updateData.expiresAt = data.expiresAt;
    if (data.storageType !== undefined) updateData.storageType = data.storageType;
    if (data.storagePath !== undefined) updateData.storagePath = data.storagePath;
    if (data.storageUrl !== undefined) updateData.storageUrl = data.storageUrl;

    const db = this.prisma.db;
    const file = await db.orm.public.File.where({ id, isDeleted: 0 })
      .include('owner', (owner) => owner.select('id', 'firstName', 'lastName', 'email'))
      .include('uploadedBy', (user) => user.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (org) => org.select('id', 'name'))
      .updateFirst(updateData);
    if (!file) throw new NotFoundException(`File with ID ${id} not found`);
    return normalizeFile(file);
  }

  async remove(id: string): Promise<void> {
    const db = this.prisma.db;
    const count = await db.orm.public.File.where({ id, isDeleted: 0 })
      .updateAndCount({ isDeleted: 1, isDeletedDT: new Date() });
    if (!count) throw new NotFoundException(`File with ID ${id} not found`);
  }

  async findByOwner(ownerId: string): Promise<File[]> {
    const db = this.prisma.db;
    const files = await db.orm.public.File
      .where({ ownerId, isDeleted: 0 })
      .orderBy((row) => row.createdAt.desc())
      .include('owner', (relation) => relation.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (relation) => relation.select('id', 'name'))
      .all();
    return files.map(normalizeFile);
  }

  async findByOrganization(orgId: string): Promise<File[]> {
    const db = this.prisma.db;
    const files = await db.orm.public.File
      .where({ orgId, isDeleted: 0 })
      .orderBy((row) => row.createdAt.desc())
      .include('owner', (relation) => relation.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (relation) => relation.select('id', 'name'))
      .all();
    return files.map(normalizeFile);
  }

  async findByStorageType(storageType: string): Promise<File[]> {
    const db = this.prisma.db;
    const files = await db.orm.public.File
      .where({ storageType, isDeleted: 0 })
      .orderBy((row) => row.createdAt.desc())
      .include('owner', (relation) => relation.select('id', 'firstName', 'lastName', 'email'))
      .include('org', (relation) => relation.select('id', 'name'))
      .all();
    return files.map(normalizeFile);
  }

  async updateProcessingStatus(id: string, status: string): Promise<File> {
    return await this.update(id, { processingStatus: status });
  }

  async updateVirusScanStatus(id: string, status: string): Promise<File> {
    return await this.update(id, { virusScanStatus: status });
  }

  async incrementDownloadCount(id: string): Promise<File> {
    const db = this.prisma.db;
    return db.transaction(async (tx) => {
      const files = tx.orm.public.File.where({ id, isDeleted: 0 });
      const file = await files.select('downloadCount').forNoKeyUpdate().first();
      if (!file) throw new NotFoundException(`File with ID ${id} not found`);

      const updated = await files
        .include('owner', (owner) => owner.select('id', 'firstName', 'lastName', 'email'))
        .include('uploadedBy', (user) => user.select('id', 'firstName', 'lastName', 'email'))
        .include('org', (org) => org.select('id', 'name'))
        .updateFirst({ downloadCount: file.downloadCount + 1, lastAccessedAt: new Date() });
      if (!updated) throw new NotFoundException(`File with ID ${id} not found`);
      return normalizeFile(updated);
    });
  }

  async getFileStats(): Promise<{
    totalFiles: number;
    totalSize: number;
    storageTypes: Record<string, number>;
    categories: Record<string, number>;
  }> {
    const db = this.prisma.db;
    const files = await db.orm.public.File.where({ isDeleted: 0 })
      .select('fileSize', 'storageType', 'category')
      .all();

    const totalFiles = files.length;
    const totalSize = files.reduce((sum, file) => sum + file.fileSize, 0);

    const storageTypes: Record<string, number> = {};
    const categories: Record<string, number> = {};

    files.forEach(file => {
      const storageType = file.storageType || 'unknown';
      const category = file.category || 'uncategorized';

      storageTypes[storageType] = (storageTypes[storageType] || 0) + 1;
      categories[category] = (categories[category] || 0) + 1;
    });

    return {
      totalFiles,
      totalSize,
      storageTypes,
      categories,
    };
  }
}
