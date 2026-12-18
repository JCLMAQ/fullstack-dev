import type { ModelPayload } from '../contract-types';

export type TodoWithRelations = ModelPayload<'Todo', {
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

