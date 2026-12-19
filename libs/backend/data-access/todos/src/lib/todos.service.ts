import { Prisma, Todo, TodoState } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { SaveTodoDto } from './todo.dto';

@Injectable()
export class TodosService {
  constructor(private prisma: PrismaClientService) {}

  /**
   * Récupère tous les todos avec pagination et filtres
   */
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.TodoWhereUniqueInput;
    where?: Prisma.TodoWhereInput;
    orderBy?: Prisma.TodoOrderByWithRelationInput;
    include?: Prisma.TodoInclude;
  } = {}) {
    const { skip, take, cursor, where, orderBy, include } = params;
    return this.prisma.query('Todo').findMany({
      skip,
      take,
      cursor,
      where,
      orderBy,
      include,
    });
  }

  // async listTodos(params: {
  //   skip?: number;
  //   take?: number;
  //   where?: Prisma.TodoWhereInput;
  //   orderBy?: Prisma.TodoOrderByWithRelationInput;
  // }): Promise<TodoWithRelations[]> {
  //   const { skip, take, where, orderBy } = params;
  //   return this.prisma.query('Todo').findMany({
  //     skip,
  //     take,
  //     where,
  //     orderBy,
  //     include: TODO_INCLUDE,
  //   });
  // }
  /**
   * Récupère un todo par ID
   */
  async findOne(
    todoWhereUniqueInput: Prisma.TodoWhereUniqueInput,
    include?: Prisma.TodoInclude
  ): Promise<Todo | null> {
    return this.prisma.query('Todo').findUnique({
      where: todoWhereUniqueInput,
      include,
    });
  }

  /**
   * Récupère un todo avec ses relations
   */
  async findOneWithRelations(
    where: Prisma.TodoWhereUniqueInput,
    include: Prisma.TodoInclude
  ) {
    return this.prisma.query('Todo').findUnique({
      where,
      include,
    });
  }

  /**
   * Crée un nouveau todo
   */
  async create(data: Prisma.TodoCreateInput): Promise<Todo> {
    return this.prisma.query('Todo').create({
      data,
      include: {
        owner: true,
        org: true,
        mainTodo: true,
      },
    });
  }

  /**
   * Crée ou met à jour un todo (upsert)
   */
  async saveUpsert(data: SaveTodoDto): Promise<Todo> {
    const {
      id,
      owner,
      org,
      Users,
      SubTodos,
      Tasks,
      Tags,
      groups,
      ...payload
    } = data;

    const db = await this.prisma.getPrisma8();
    const todos = db.orm.public.Todo
      .include('owner')
      .include('org')
      .include('mainTodo')
      .include('SubTodos');

    if (!id) return todos.create(payload);

    if (payload.ownerId && payload.orderTodo !== undefined && payload.title) {
      return todos.upsert({ create: { ...payload, id }, update: payload });
    }

    const updated = await todos.where({ id }).updateFirst(payload);
    if (!updated) throw new NotFoundException(`Todo with ID ${id} not found`);
    return updated;
  }

  /**
   * Met à jour un todo
   */
  async update(params: {
    where: Prisma.TodoWhereUniqueInput;
    data: Prisma.TodoUpdateInput;
    include?: Prisma.TodoInclude;
  }): Promise<Todo> {
    const { where, data, include } = params;
    return this.prisma.query('Todo').update({
      data,
      where,
      include: include || {
        owner: true,
        org: true,
        mainTodo: true,
        SubTodos: true,
      },
    });
  }

  /**
   * Suppression logique d'un todo
   */
  async remove(where: Prisma.TodoWhereUniqueInput): Promise<Todo> {
    return this.prisma.query('Todo').update({
      where,
      data: {
        isDeleted: 1,
        isDeletedDT: new Date(),
      },
    });
  }

  /**
   * Suppression définitive d'un todo
   */
  async deletePermanently(where: Prisma.TodoWhereUniqueInput): Promise<Todo> {
    return this.prisma.query('Todo').delete({
      where,
    });
  }

  /**
   * Récupère les sous-todos d'un todo principal
   */
  async findSubTodos(mainTodoId: string) {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.Todo.where({
      mainTodoId,
      isDeleted: 0,
    })
      .include('owner')
      .include('Users', (relation) => relation.include('user'))
      .orderBy((row) => row.orderTodo.asc())
      .all();
  }

  /**
   * Récupère les todos par état
   */
  async findByState(state: TodoState, orgId?: string) {
    const where: Prisma.TodoWhereInput = {
      todoState: state,
      isDeleted: 0,
    };

    if (orgId) {
      where.orgId = orgId;
    }

    return this.prisma.query('Todo').findMany({
      where,
      include: {
        owner: true,
        org: true,
        Users: {
          include: {
            user: true,
          },
        },
      },
      orderBy: {
        orderTodo: 'asc',
      },
    });
  }

  /**
   * Récupère les todos assignés à un utilisateur
   */
  async findByUser(userId: string) {
    return this.prisma.query('Todo').findMany({
      where: {
        Users: {
          some: {
            userId,
            isAssigned: true,
          },
        },
        isDeleted: 0,
      },
      include: {
        owner: true,
        org: true,
        mainTodo: true,
        Users: {
          include: {
            user: true,
          },
        },
      },
      orderBy: {
        orderTodo: 'asc',
      },
    });
  }

  /**
   * Récupère les todos d'une organisation
   */
  async findByOrganization(orgId: string) {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.Todo.where({
      orgId,
      isDeleted: 0,
    })
      .include('owner')
      .include('Users', (relation) => relation.include('user'))
      .include('SubTodos', (relation) => relation.include('owner'))
      .orderBy((row) => row.orderTodo.asc())
      .all();
  }

  /**
   * Change l'état d'un todo
   */
  async changeState(todoId: string, newState: TodoState): Promise<Todo> {
    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.Todo.where({ id: todoId })
      .include('owner')
      .include('org')
      .include('Users', (link) => link.include('user'))
      .updateFirst({ todoState: newState });
    if (!updated) throw new NotFoundException(`Todo with ID ${todoId} not found`);
    return updated;
  }

  /**
   * Assigne un utilisateur à un todo
   */
  async assignUser(todoId: string, userId: string, comment?: string) {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.UserTodoLink
      .include('user')
      .include('todo')
      .create({ todoId, userId, isAssigned: true, isAuthor: false, comment: comment || '' });
  }

  /**
   * Désassigne un utilisateur d'un todo
   */
  async unassignUser(todoId: string, userId: string) {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.UserTodoLink.where({ userId, todoId }).deleteFirst();
    if (!deleted) throw new NotFoundException('User is not assigned to this todo');
    return deleted;
  }

  /**
   * Compte le nombre de todos par filtre
   */
  async count(where?: Prisma.TodoWhereInput): Promise<number> {
    return this.prisma.query('Todo').count({ where });
  }

  async countTodos(where: Prisma.TodoWhereInput): Promise<number> {
    return this.prisma.query('Todo').count({ where });
  }

}
