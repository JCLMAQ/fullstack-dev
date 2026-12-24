import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { UserFollowersService } from './userFollowers.service';

describe('UserFollowersService', () => {
  let service: UserFollowersService;
  const create = jest.fn<() => Promise<object>>();
  const userIncluded = { include: jest.fn(() => ({ create })) };
  const collection = { include: jest.fn(() => userIncluded) };
  const getDb = jest.fn(() => ({
    orm: { public: { UserFollowerLink: collection } },
  }));

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [UserFollowersService, { provide: PrismaClientService, useValue: { get db() { return getDb(); } } }],
    }).compile();

    service = module.get(UserFollowersService);
  });

  it('creates a follow with both related users through Prisma 8', async () => {
    const follow = { user_id: 'target', follower_id: 'follower' };
    create.mockResolvedValue(follow);

    await expect(service.followUser('target', 'follower')).resolves.toEqual(follow);
    expect(collection.include).toHaveBeenCalledWith('user');
    expect(userIncluded.include).toHaveBeenCalledWith('follower');
    expect(create).toHaveBeenCalledWith(expect.objectContaining(follow));
  });

  it('rejects self-follows before requesting a database client', async () => {
    await expect(service.followUser('target', 'target')).rejects.toThrow('Users cannot follow themselves');
    expect(getDb).not.toHaveBeenCalled();
  });
});
