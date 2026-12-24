import { PrismaClientService } from '@db/prisma-client';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { GroupsService } from './groups.service';

describe('GroupsService', () => {
  const members = [{ id: 'one' }, { id: 'two' }];
  const counts = { Members: 2, Tasks: 3, Todos: 4, Posts: 5, Files: 6 };
  const group = {
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    include: jest.fn().mockReturnThis(),
    all: jest.fn<() => Promise<object[]>>(),
    first: jest.fn<() => Promise<object>>(),
    updateFirst: jest.fn<(data: { Members: (relation: object) => unknown }) => Promise<object>>(),
  };
  let service: GroupsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const db = { orm: { public: { Group: group, User: group } } };
    const module = await Test.createTestingModule({
      providers: [GroupsService, { provide: PrismaClientService, useValue: { db } }],
    }).compile();
    service = module.get(GroupsService);
  });

  it('returns counts without member rows for public groups', async () => {
    group.all.mockResolvedValueOnce([{ id: 1, ...counts }]);
    await expect(service.findPublicGroups()).resolves.toEqual([{ id: 1, _count: counts }]);
  });

  it('separates the member list from the counts for an organization', async () => {
    group.all.mockResolvedValueOnce([{ id: 1, ...counts, Members: { rows: members, count: 2 } }]);
    await expect(service.findByOrganization('org')).resolves.toEqual([
      { id: 1, Members: members, _count: counts },
    ]);
  });

  it('disconnects only the requested member', async () => {
    const disconnect = jest.fn();
    group.first.mockResolvedValueOnce({ id: 1, Members: members });
    group.updateFirst.mockImplementationOnce(async ({ Members }) => {
      Members({ disconnect });
      return { id: 1 };
    });
    await service.removeUserFromGroup(1, 'two');
    expect(group.where).toHaveBeenLastCalledWith({ id: 1 });
    expect(disconnect).toHaveBeenCalledWith([{ id: 'two' }]);
  });
});
