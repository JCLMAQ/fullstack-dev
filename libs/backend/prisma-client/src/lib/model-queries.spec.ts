import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { modelQueries, type Database } from './model-queries';

describe('Prisma 8 dynamic model queries', () => {
  it('loads relation rows and counts while retaining the existing response DTO', async () => {
    const member = { id: 'member-id' };
    const count = jest.fn(() => 'count-projection');
    const orderBy = jest.fn();
    const combine = jest.fn();
    const branch = { count, combine };
    const root = {
      where: jest.fn(() => root),
      orderBy: orderBy.mockImplementation(() => root),
      include: jest.fn((_name: string, refine: (query: typeof branch) => unknown) => {
        refine(branch);
        return root;
      }),
      all: jest.fn(async () => [{ id: 1, Members: { rows: [member], count: 1 } }]),
    };
    const db = { orm: { public: { Group: root } } } as unknown as Database;

    const groups = await modelQueries('Group', async () => db).findMany({
      include: { Members: true, _count: { select: { Members: true } } },
    });

    expect(groups).toEqual([{ id: 1, Members: [member], _count: { Members: 1 } }]);
    expect(combine).toHaveBeenCalledWith({ rows: branch, count: 'count-projection' });
  });

  it('rejects a mutation without a unique key before accessing the database', async () => {
    const getDatabase = jest.fn<() => Promise<Database>>();
    const query = modelQueries('Phone', getDatabase);

    await expect(query.delete({ where: {} })).rejects.toBeInstanceOf(BadRequestException);
    expect(getDatabase).not.toHaveBeenCalled();
  });
});
