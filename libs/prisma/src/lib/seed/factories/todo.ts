import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization, User } from '../../../index';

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
