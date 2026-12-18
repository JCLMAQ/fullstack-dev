import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type {
  Organization,
  Prisma,
  Todo,
  User,
} from '../../generated/prisma/browser';

export const dataTask = (
  i: number,
  user: Pick<User, 'id'>,
  organization: Pick<Organization, 'id'>,
): Prisma.TaskCreateInput => {
  const content = faker.lorem.paragraph();
  const title = 'task ' + i.toString();
  const published = faker.datatype.boolean();
  const orderTask = faker.number.int(100);
  // const createdAt = faker.date.recent(15).toISOString();
  const dataTask = {
    content,
    title,
    published,
    orderTask,
    org: { connect: { id: organization.id } },
    owner: { connect: { id: user.id } },
  };

  return dataTask;
};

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
