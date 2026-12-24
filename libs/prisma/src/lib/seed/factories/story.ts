import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { User } from '../../../index';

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
