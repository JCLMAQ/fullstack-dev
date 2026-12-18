import type { User } from '../../generated/prisma/browser';

// alternatively can make both as optional, and create new relations if absent
export const dataUserFollower = (
  user: Pick<User, 'id'>,
  follower: Pick<User, 'id'>,
) => ({
  user_id: user.id,
  follower_id: follower.id,
});
