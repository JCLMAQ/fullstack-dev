import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization, Prisma, User } from '../../generated/prisma/browser';

export const dataTodo = (
  i: number,
  user: Pick<User, 'id'>,
  organization: Pick<Organization, 'id'>,
): Prisma.TodoCreateInput => {
  const content = faker.lorem.paragraph();
  const title = 'todo ' + i.toString();
  const published = faker.datatype.boolean();
  const orderTodo = faker.number.int(100);
  // const createdAt = faker.date.recent(15).toISOString();
  const dataTodo = {
    content,
    title,
    published,
    orderTodo,
    org: { connect: { id: organization.id } },
    owner: { connect: { id: user.id } },
  };

  return dataTodo;
};

export const createTodo = async (
  iOrg: number,
  iUser: number,
  i: number,
  org: Pick<Organization, 'id'>,
  user: Pick<User, 'id'>,
  orm: SeedOrm,
) => {
  console.log(
    'Todo: ',
    i.toString() + '/ Org: ' + iOrg.toString() + '/User: ' + iUser.toString(),
  );
  const todo = await orm.Todo.create({
    title:
      'todo ' +
      i.toString() +
      '/ Org: ' +
      iOrg.toString() +
      '/User: ' +
      iUser.toString(),
    content: faker.lorem.paragraph(),
    published: faker.datatype.boolean(),
    orderTodo: faker.number.int(100),
    orgId: org.id,
    ownerId: user.id,
  });
  return todo;
};
