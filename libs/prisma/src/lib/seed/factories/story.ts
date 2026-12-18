import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Prisma, User } from '../../generated/prisma/browser';

export const dataStory = (user: Pick<User, 'id'>): Prisma.StoryCreateInput => {
  const caption = faker.lorem.paragraph();
  return {
    caption,
    user: { connect: { id: user.id } },
  };
};

export const createStory = async (
  iOrg: number,
  iUser: number,
  i: number,
  user: Pick<User, 'id'>,
  orm: SeedOrm,
) => {
  console.log(
    'Story: ',
    i.toString() + '/ Org: ' + iOrg.toString() + '/User: ' + iUser.toString(),
  );
  const story = await orm.Story.create({
    caption: faker.lorem.paragraph(),
    user_id: user.id,
  });
  return story;
};
