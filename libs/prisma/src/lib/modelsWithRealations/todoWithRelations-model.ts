import type {
  Prisma
} from '../generated/prisma/browser';

export type TodoWithRelations = Prisma.TodoGetPayload<{
  include: {
    groups: true;
    owner: true;
    org: true;
    mainTodo: true;
    SubTodos: {
      include: {
        owner: true;
        Users: {
          include: {
            user: true,
          },
        },
      },
    },
    Users: {
      include: {
        user: true,
      },
    },
    Tasks: true;
    Tags: true;
  }
}>;

