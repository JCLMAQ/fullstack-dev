import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization, User } from '../../../index';

export const createGroup = async (
  i: number,
  iOrg: number,
  iUser: number,
  org: Pick<Organization, 'id'>,
  user: Pick<User, 'id'>,
  orm: SeedOrm,
) => {
  console.log(
    'Group: ',
    i.toString() + '/ Org: ' + iOrg.toString() + '/User: ' + iUser.toString(),
  );
  const group = await orm.Group.create({
    description: faker.lorem.paragraph(),
    name:
      'Group' +
      i.toString() +
      '/ Org: ' +
      iOrg.toString() +
      '/User: ' +
      iUser.toString(),
    isActiv: faker.date.recent({}),
    orderGroup: faker.number.int(100),
    orgId: org.id,
    ownerId: user.id,
    Members: (relation) => relation.connect({ id: user.id }),
  });
  return group;
};
