import { PrismaClientService } from '@db/prisma-client';
import { Test } from '@nestjs/testing';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

describe('TasksController', () => {
  let controller: TasksController;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [TasksService, { provide: PrismaClientService, useValue: {} }],
      controllers: [TasksController],
    }).compile();

    controller = module.get(TasksController);
  });

  it('should be defined', () => {
    expect(controller).toBeTruthy();
  });
});
