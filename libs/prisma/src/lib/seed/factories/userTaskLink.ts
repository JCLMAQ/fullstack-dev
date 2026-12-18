import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Prisma, Task, User } from '../../generated/prisma/browser';

// alternatively can make both as optional, and create new relations if absent
const comment= faker.lorem.paragraph();

export const dataUserTaskLink = (
  user: User,
  task: Task,
): Prisma.UserTaskLinkCreateInput => ({
  user: { connect: { id: user.id } },
  task: { connect: { id: task.id } },
  comment
});

export const createUserTaskLink = async (task: Task, user: User, orm: SeedOrm) => {

  return orm.UserTaskLink.create({ userId: user.id, taskId: task.id, comment });
}
