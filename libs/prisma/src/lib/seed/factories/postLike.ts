import type { Post, User } from '../../generated/prisma/browser';

// alternatively can make both as optional, and create new relations if absent
export const dataPostLike = (
  user: Pick<User, 'id'>,
  post: Pick<Post, 'id'>,
) => ({
  user_id: user.id,
  post_id: post.id,
});
