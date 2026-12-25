import { jest } from '@jest/globals';
import { PrismaClientService } from '@db/prisma-client';
import { Test } from '@nestjs/testing';
import { PostLikesService } from './postLikes.service';

describe('PostLikesService', () => {
  let service: PostLikesService;

  const links = {
    where: jest.fn().mockReturnThis(),
    include: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    first: jest.fn<() => Promise<object | null>>(),
    create: jest.fn<() => Promise<object>>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const db = { orm: { public: { UserPostLikeLink: links } } };
    const module = await Test.createTestingModule({
      providers: [PostLikesService, { provide: PrismaClientService, useValue: { db } }],
    }).compile();

    service = module.get(PostLikesService);
  });

  it('checks a like without loading its related records', async () => {
    links.first.mockResolvedValueOnce(null).mockResolvedValueOnce({ user_id: 'u' });
    expect(await service.hasUserLikedPost('u', 'p')).toBe(false);
    expect(await service.hasUserLikedPost('u', 'p')).toBe(true);
    expect(links.where).toHaveBeenCalledWith({ user_id: 'u', post_id: 'p' });
    expect(links.select).toHaveBeenCalledWith('user_id');
    expect(links.include).not.toHaveBeenCalled();
  });

  it('creates a link using native foreign keys and preserves its relations', async () => {
    const row = { user_id: 'u', post_id: 'p' };
    links.create.mockResolvedValueOnce(row);
    expect(await service.likePost('u', 'p')).toEqual(row);
    expect(links.create).toHaveBeenCalledWith(row);
    expect(links.include).toHaveBeenCalledWith('user');
    expect(links.include).toHaveBeenCalledWith('post');
  });
});
