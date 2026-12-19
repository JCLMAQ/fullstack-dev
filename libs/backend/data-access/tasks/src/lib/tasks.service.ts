import { Prisma, Task, TaskState } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';

// Helper function for type-safe error handling
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaClientService) {}

  // Create a new task
  async create(data: Prisma.TaskCreateInput): Promise<Task> {
    try {
      return await this.prisma.query('Task').create({
        data,
        include: {
          owner: true,
          org: true,
          groups: true,
          mainTask: true,
          SubTasks: true,
          Users: {
            include: {
              user: true,
            },
          },
          todo: true,
        },
      });
    } catch (error) {
      throw new BadRequestException(`Failed to create task: ${getErrorMessage(error)}`);
    }
  }

  // Find all tasks with optional filters
  async findAll(params?: {
    skip?: number;
    take?: number;
    where?: Prisma.TaskWhereInput;
    orderBy?: { [key: string]: 'asc' | 'desc' };
    include?: Prisma.TaskInclude;
  }): Promise<Task[]> {
    const { skip, take, where, orderBy, include } = params || {};

    try {
      return await this.prisma.query('Task').findMany({
        skip,
        take,
        where,
        orderBy: orderBy || { orderTask: 'asc' },
        include: include || {
          owner: true,
          org: true,
          groups: true,
          mainTask: true,
          Users: {
            include: {
              user: true,
            },
          },
          _count: {
            select: {
              SubTasks: true,
              Users: true,
            },
          },
        },
      });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch tasks: ${getErrorMessage(error)}`);
    }
  }

  // Find task by ID
  async findOne(id: string): Promise<Task> {
    try {
      const db = await this.prisma.getPrisma8();
      const task = await db.orm.public.Task
        .where({ id })
        .include('owner')
        .include('org')
        .include('groups')
        .include('mainTask')
        .include('SubTasks')
        .include('Users', (relation) => relation.include('user'))
        .include('todo')
        .first();

      if (!task) {
        throw new NotFoundException(`Task with ID ${id} not found`);
      }

      return task;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to fetch task: ${getErrorMessage(error)}`);
    }
  }

  // Update task
  async update(id: string, data: Prisma.TaskUpdateInput): Promise<Task> {
    try {
      const db = await this.prisma.getPrisma8();
      const existingTask = await db.orm.public.Task.where({ id }).first();

      if (!existingTask) {
        throw new NotFoundException(`Task with ID ${id} not found`);
      }

      return await this.prisma.query('Task').update({
        where: { id },
        data,
        include: {
          owner: true,
          org: true,
          groups: true,
          mainTask: true,
          SubTasks: true,
          Users: {
            include: {
              user: true,
            },
          },
          todo: true,
        },
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to update task: ${getErrorMessage(error)}`);
    }
  }

  private async updateTaskFields(
    id: string,
    data: Partial<Pick<Task, 'isDeleted' | 'isDeletedDT' | 'published' | 'taskState' | 'orderTask'>>,
  ): Promise<Task> {
    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.Task.where({ id })
      .include('owner')
      .include('org')
      .include('groups')
      .include('mainTask')
      .include('SubTasks')
      .include('Users', (link) => link.include('user'))
      .include('todo')
      .updateFirst(data);
    if (!updated) throw new NotFoundException(`Task with ID ${id} not found`);
    return updated;
  }

  // Delete task (soft delete)
  async remove(id: string): Promise<Task> {
    try {
      return await this.updateTaskFields(id, { isDeleted: 1, isDeletedDT: new Date(), published: false });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to delete task: ${getErrorMessage(error)}`);
    }
  }

  private async listTasks(
    where: Partial<Pick<Task, 'ownerId' | 'orgId' | 'taskState' | 'mainTaskId' | 'published'>>,
    options: { includeParent?: boolean; userId?: string; searchTerm?: string } = {},
  ): Promise<Task[]> {
    const { includeParent = true, userId, searchTerm } = options;
    const db = await this.prisma.getPrisma8();
    let tasks = db.orm.public.Task.where({ ...where, isDeleted: 0 });
    if (userId !== undefined) tasks = tasks.where((row) => row.Users.some({ userId }));
    if (searchTerm !== undefined) {
      const pattern = `%${searchTerm}%`;
      tasks = tasks.where((row) => or(row.title.ilike(pattern), row.content.ilike(pattern)));
    }
    const selected = tasks
      .include('owner')
      .include('org')
      .include('groups')
      .include('Users', (links) => links.combine({ rows: links.include('user'), count: links.count() }))
      .include('SubTasks', (subtasks) => subtasks.count());
    const withParent = includeParent ? selected.include('mainTask') : selected;
    const rows = await (userId === undefined ? withParent.orderBy((row) => row.orderTask.asc()) : withParent).all();
    return rows.map(({ Users, SubTasks, ...task }) => ({
      ...task,
      Users: Users.rows,
      _count: { Users: Users.count, SubTasks },
    }));
  }

  // Find tasks by owner
  async findByOwner(ownerId: string): Promise<Task[]> {
    try {
      return await this.listTasks({ ownerId });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch tasks for owner: ${getErrorMessage(error)}`);
    }
  }

  // Find tasks by organization
  async findByOrganization(orgId: string): Promise<Task[]> {
    try {
      return await this.listTasks({ orgId });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch tasks for organization: ${getErrorMessage(error)}`);
    }
  }

  // Find tasks by state
  async findByState(taskState: TaskState): Promise<Task[]> {
    try {
      return await this.listTasks({ taskState });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch tasks by state: ${getErrorMessage(error)}`);
    }
  }

  // Update task state
  async updateState(id: string, newState: TaskState): Promise<Task> {
    try {
      return await this.updateTaskFields(id, { taskState: newState });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to update task state: ${getErrorMessage(error)}`);
    }
  }

  // Find sub-tasks for a main task
  async findSubTasks(mainTaskId: string): Promise<Task[]> {
    try {
      return await this.listTasks({ mainTaskId }, { includeParent: false });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch sub-tasks: ${getErrorMessage(error)}`);
    }
  }

  // Assign user to task
  async assignUserToTask(taskId: string, userId: string, comment = ''): Promise<Task> {
    try {
      const db = await this.prisma.getPrisma8();
      const task = await db.orm.public.Task
        .where({ id: taskId })
        .include('Users')
        .first();

      if (!task) {
        throw new NotFoundException(`Task with ID ${taskId} not found`);
      }

      const user = await db.orm.public.User.where({ id: userId }).select('id').first();

      if (!user) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      // Check if user is already assigned to the task
      const isUserAssigned = task.Users.some((userTaskLink: { userId: string }) => userTaskLink.userId === userId);
      if (isUserAssigned) {
        throw new BadRequestException(`User is already assigned to this task`);
      }

      // Create user-task link
      await db.orm.public.UserTaskLink.create({ userId, taskId, comment });

      return await this.findOne(taskId);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(`Failed to assign user to task: ${getErrorMessage(error)}`);
    }
  }

  // Remove user from task
  async removeUserFromTask(taskId: string, userId: string): Promise<Task> {
    try {
      const db = await this.prisma.getPrisma8();
      const task = await db.orm.public.Task
        .where({ id: taskId })
        .include('Users')
        .first();

      if (!task) {
        throw new NotFoundException(`Task with ID ${taskId} not found`);
      }

      // Check if user is assigned to the task
      const isUserAssigned = task.Users.some((userTaskLink: { userId: string }) => userTaskLink.userId === userId);
      if (!isUserAssigned) {
        throw new BadRequestException(`User is not assigned to this task`);
      }

      // Remove user-task link
      const deleted = await db.orm.public.UserTaskLink.where({ userId, taskId }).deleteFirst();
      if (!deleted) throw new BadRequestException('User is not assigned to this task');

      return await this.findOne(taskId);
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(`Failed to remove user from task: ${getErrorMessage(error)}`);
    }
  }

  // Find tasks assigned to user
  async findTasksForUser(userId: string): Promise<Task[]> {
    try {
      return await this.listTasks({}, { userId });
    } catch (error) {
      throw new BadRequestException(`Failed to fetch tasks for user: ${getErrorMessage(error)}`);
    }
  }

  // Search tasks by title or content
  async searchTasks(searchTerm: string): Promise<Task[]> {
    try {
      return await this.listTasks({ published: true }, { searchTerm });
    } catch (error) {
      throw new BadRequestException(`Failed to search tasks: ${getErrorMessage(error)}`);
    }
  }

  // Update task order
  async updateTaskOrder(id: string, newOrder: number): Promise<Task> {
    try {
      return await this.updateTaskFields(id, { orderTask: newOrder });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Failed to update task order: ${getErrorMessage(error)}`);
    }
  }
}
