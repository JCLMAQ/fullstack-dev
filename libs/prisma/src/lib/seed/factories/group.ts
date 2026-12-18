import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization, Prisma, User } from '../../generated/prisma/browser';

export const dataGroup = (
  user: Pick<User, 'id'>,
  organization: Pick<Organization, 'id'>,
): Prisma.GroupCreateInput => {
  const description = faker.lorem.paragraph();
  const name = faker.lorem.sentence(5);
  const isActiv = faker.date.recent({});
  const orderGroup = faker.number.int(100);
  // const created_at = faker.date.recent({15}).toISOString();

  return {
    description,
    name,
    isActiv,
    orderGroup,
    org: { connect: { id: organization.id } },
    owner: { connect: { id: user.id } },
    Members: { connect: { id: user.id } },
  };
};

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
