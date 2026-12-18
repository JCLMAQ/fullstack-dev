import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Post, User } from '../../generated/prisma/browser';

export const createCommentsForPost = async (
  post: Pick<Post, 'id' | 'ownerId'>,
  users: readonly Pick<User, 'id'>[],
  commentsPerPost: number,
  orm: SeedOrm,
): Promise<void> => {
  // Get random comments from different users (avoid post owner commenting their own post)
  const postOwner = post.ownerId;
  const eligibleUsers = users.filter((u) => u.id !== postOwner);

  const selectedUsers = faker.helpers
    .shuffle(eligibleUsers)
    .slice(0, Math.min(commentsPerPost, eligibleUsers.length));

  for (const user of selectedUsers) {
    await orm.Comment.create({
      orderComment: faker.number.int(100),
      content: faker.lorem.sentences({ min: 1, max: 3 }),
      published: faker.datatype.boolean({ probability: 0.8 }),
      authorId: user.id,
      postId: post.id,
    });
  }
};
