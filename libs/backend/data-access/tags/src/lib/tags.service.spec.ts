import { jest } from '@jest/globals';
import { PrismaClientService } from '@db/prisma-client';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TagsService } from './tags.service';

describe('TagsService', () => {
  let service: TagsService;
  const tags = {
    where: jest.fn().mockReturnThis(),
    include: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    first: jest.fn<() => Promise<object | null>>(),
    updateFirst: jest.fn<() => Promise<object | null>>(),
    all: jest.fn<() => Promise<object[]>>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const db = { orm: { public: { TagValue: tags } } };
    const module = await Test.createTestingModule({
      providers: [TagsService, { provide: PrismaClientService, useValue: { db } }],
    }).compile();
    service = module.get(TagsService);
  });

  it('throws when the tag is missing', async () => {
    tags.first.mockResolvedValueOnce(null);
    await expect(service.getTagById(1)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('counts usages separately from child tags', async () => {
    tags.all.mockResolvedValueOnce([{ id: 1, SubTags: 9, Todos: 1, Tasks: 2, Groups: 3, Posts: 4, Files: 5 }]);
    await expect(service.listTags({})).resolves.toEqual([{ id: 1, subTagCount: 9, usageCount: 15 }]);
  });

  it('soft deletes an active tag and preserves nullable file tags', async () => {
    const deleted = { id: 2, isDeleted: 1, Files: [{ tags: null }, { tags: ['a', null] }] };
    tags.first.mockResolvedValueOnce({ isDeleted: 0 });
    tags.updateFirst.mockResolvedValueOnce(deleted);
    await expect(service.softDeleteTag(2)).resolves.toEqual(deleted);
    expect(tags.where).toHaveBeenLastCalledWith({ id: 2, isDeleted: 0 });
    expect(tags.updateFirst).toHaveBeenCalledWith({ isDeleted: 1, isDeletedDT: expect.any(Date) });
  });

  it('prevents restoring a non-deleted tag', async () => {
    tags.first.mockResolvedValueOnce({ isDeleted: 0 });
    await expect(service.restoreTag(3)).rejects.toBeInstanceOf(BadRequestException);
    expect(tags.updateFirst).not.toHaveBeenCalled();
  });

  it('restores a deleted tag and clears its deletion date', async () => {
    tags.first.mockResolvedValueOnce({ isDeleted: 1 });
    tags.updateFirst.mockResolvedValueOnce({ id: 3, isDeleted: 0, Files: [] });
    await service.restoreTag(3);
    expect(tags.where).toHaveBeenLastCalledWith({ id: 3, isDeleted: 1 });
    expect(tags.updateFirst).toHaveBeenCalledWith({ isDeleted: 0, isDeletedDT: null });
  });
});
