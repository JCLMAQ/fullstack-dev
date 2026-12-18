import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Category, Organization, User } from '../../generated/prisma/browser';

export const createPost = async (
  iOrg: number,
  iUser: number,
  z: number,
  org: Pick<Organization, 'id'>,
  user: Pick<User, 'id'>,
  cat: Pick<Category, 'id'>,
  orm: SeedOrm,
) => {
  console.log('Posts: ', z, '/Org: ', iOrg, '/User: ', iUser);

  const post = await orm.Post.create({
    title:
      'post : ' +
      z.toString() +
      '/ Org: ' +
      iOrg.toString() +
      '/User: ' +
      iUser.toString(),
    content: faker.lorem.paragraph(),
    published: faker.datatype.boolean(),
    orderPost: faker.number.int(100),
    orgId: org.id,
    ownerId: user.id,
    Categories: (categories) => categories.connect({ id: cat.id }),
  });
  return post;
};
