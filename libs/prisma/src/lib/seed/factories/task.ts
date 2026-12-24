import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization, Todo, User } from '../../../index';

export const createTask = async (
  iOrg: number,
  iUser: number,
  i: number,
  org: Pick<Organization, 'id'>,
  user: Pick<User, 'id'>,
  iTodo: number,
  todo: Pick<Todo, 'id'>,
  orm: SeedOrm,
) => {
  console.log(
    'Task: ',
    i.toString() +
      '/ Org: ' +
      iOrg.toString() +
      '/User: ' +
      iUser.toString() +
      '/Todo: ' +
      iTodo.toString(),
  );
  const task = await orm.Task.create({
    title:
      'task ' +
      i.toString() +
      '/ Org: ' +
      iOrg.toString() +
      '/User: ' +
      iUser.toString(),
    content: faker.lorem.paragraph(),
    published: faker.datatype.boolean(),
    orderTask: faker.number.int(100),
    orgId: org.id,
    ownerId: user.id,
    todoId: todo.id,
  });
  return task;
};
