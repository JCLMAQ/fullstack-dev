import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { modelWrite } from './model-query-input';
import { bulkData, modelQueries, readPage, updateRow, type Database } from './model-queries';

describe('Prisma 8 dynamic model queries', () => {
  it('loads relation rows and counts while retaining the existing response DTO', async () => {
    const member = { id: 'member-id' };
    const count = jest.fn(() => 'count-projection');
    const combine = jest.fn();
    const branch = { count, combine };
    const root = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      include: jest.fn(function (this: unknown, _name: string, refine: (query: typeof branch) => unknown) {
        refine(branch);
        return this;
      }),
      all: jest.fn(async () => [{ id: 1, Members: { rows: [member], count: 1 } }]),
    };
    const db = { orm: { public: { Group: root } } } as unknown as Database;

    const groups = await modelQueries('Group', db).findMany({
      include: { Members: true, _count: { select: { Members: true } } },
    });

    expect(groups).toEqual([{ id: 1, Members: [member], _count: { Members: 1 } }]);
    expect(combine).toHaveBeenCalledWith({ rows: branch, count: 'count-projection' });
  });

  it('rejects a mutation without a unique key before accessing the database', async () => {
    const getOrm = jest.fn<() => Database['orm']>();
    const query = modelQueries('Phone', { get orm() { return getOrm(); } } as Database);

    await expect(query.delete({ where: {} })).rejects.toBeInstanceOf(BadRequestException);
    expect(getOrm).not.toHaveBeenCalled();
  });

  it('uses the single-row terminals for update and delete', async () => {
    const where = { id: 7 };
    const data = { slug: 'new' };
    const row = { ...where, ...data };
    const root = {
      where: jest.fn().mockReturnThis(),
      forNoKeyUpdate: jest.fn().mockReturnThis(),
      first: jest.fn(async () => ({ ...where, slug: 'old' })),
      updateFirst: jest.fn(async () => row),
      deleteFirst: jest.fn(async () => row),
    };
    const orm = { public: { Word: root } };
    const db = { orm, transaction: (run: (tx: object) => unknown) => run({ orm }) } as unknown as Database;
    const words = modelQueries('Word', db);

    await expect(words.update({ where, data })).resolves.toEqual(row);
    await expect(words.delete({ where })).resolves.toEqual(row);
    expect(root.updateFirst).toHaveBeenCalledTimes(1);
    expect(root.updateFirst).toHaveBeenCalledWith(data);
    expect(root.deleteFirst).toHaveBeenCalledTimes(1);
  });

  it('uses a unique filter for a single nested write on a collection', () => {
    const updateAll = jest.fn();
    const deleteAll = jest.fn();
    const where = jest.fn(() => ({ updateAll, deleteAll }));
    const apply = (changes: object) => {
      const write = modelWrite('Word', { translations: changes }, true);
      const mutate = write['translations'];
      if (typeof mutate !== 'function') throw new Error('Expected nested mutation');
      mutate({ where });
    };

    expect(() => apply({ delete: true })).toThrow(BadRequestException);
    expect(() => apply({ update: { where: {}, data: { text: 'test' } } })).toThrow(BadRequestException);
    expect(where).not.toHaveBeenCalled();
    apply({ update: { where: { id: 3 }, data: { text: 'test' } } });
    apply({ delete: { wordId_languageId: { wordId: 7, languageId: 2 } } });
    expect(updateAll).toHaveBeenCalledWith({ text: 'test' });
    expect(deleteAll).toHaveBeenCalledTimes(1);
  });

  it('uses single-row terminals for nested to-one writes', () => {
    const updateFirst = jest.fn();
    const deleteFirst = jest.fn();
    const where = jest.fn(() => ({ updateFirst, deleteFirst }));
    for (const changes of [{ update: { name: 'French' } }, { delete: true }]) {
      const mutate = modelWrite('Translation', { language: changes }, true)['language'];
      if (typeof mutate !== 'function') throw new Error('Expected nested mutation');
      mutate({ where });
    }
    expect(updateFirst).toHaveBeenCalledWith({ name: 'French' });
    expect(deleteFirst).toHaveBeenCalledTimes(1);
  });
});

describe('readPage', () => {
  it('does not execute the projection when a cursor row is missing', async () => {
    const Word = { where: jest.fn().mockReturnThis(), first: jest.fn(async () => null) };
    const db = { orm: { public: { Word } } } as unknown as Database;
    const project = jest.fn(async () => []);
    await expect(readPage(db, 'Word', { cursor: { id: 8 } }, project)).resolves.toEqual([]);
    expect(Word.first).toHaveBeenCalledTimes(1);
    expect(project).not.toHaveBeenCalled();
  });

  it('reverses the SQL order and restores result order for a negative take', async () => {
    const desc = jest.fn();
    const Word = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn(function (this: unknown, order: (row: object, context: object) => unknown) {
        order({ id: { desc } }, {});
        return this;
      }),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      all: jest.fn(async () => [{ id: 2 }, { id: 1 }]),
    };
    const db = { orm: { public: { Word } } } as unknown as Database;
    const rows = await readPage(db, 'Word', { skip: 1, take: -2 }, (query) => query.all());
    expect(desc).toHaveBeenCalledWith({ nulls: 'first' });
    expect(Word.offset).toHaveBeenCalledWith(1);
    expect(Word.limit).toHaveBeenCalledWith(2);
    expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
  });
});

describe('Prisma 8 HTTP updates', () => {
  it('converts scalar set operations and rejects division by zero for bulk writes', () => {
    expect(bulkData('OrgDomain', { published: { set: false } })).toEqual({ published: false });
    expect(() => bulkData('OrgDomain', { isDeleted: { divide: 0 } })).toThrow(BadRequestException);
  });

  it('rejects nested writes when updating multiple records', () => {
    expect(() => bulkData('OrgDomain', { org: { update: { name: 'changed' } } }))
      .toThrow(BadRequestException);
  });

  it('never applies an update without a unique key', async () => {
    const apply = jest.fn(async () => ({}));
    const db = { transaction: async (run: (tx: object) => unknown) => run({}) } as unknown as Database;
    await expect(updateRow(db, 'Word', {} as never, { slug: 'changed' }, apply))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(apply).not.toHaveBeenCalled();
  });

  it('resolves a relation set against the locked row before applying its delta', async () => {
    const members = [{ id: 'keep' }, { id: 'remove' }];
    const Group = {
      where: jest.fn().mockReturnThis(),
      forNoKeyUpdate: jest.fn().mockReturnThis(),
      include: jest.fn().mockReturnThis(),
      first: jest.fn(async () => ({ id: 1, Members: members })),
    };
    const User = {
      where: jest.fn().mockReturnThis(),
      first: jest.fn<() => Promise<object>>().mockResolvedValueOnce({ id: 'keep' }).mockResolvedValueOnce({ id: 'add' }),
    };
    const tx = { orm: { public: { Group, User } } };
    const db = { transaction: (run: (tx: object) => unknown) => run(tx) } as unknown as Database;
    const connect = jest.fn();
    const disconnect = jest.fn();
    await updateRow(db, 'Group', { id: 1 }, { Members: { set: [{ id: 'keep' }, { id: 'add' }] } },
      async (_query, values) => {
        const mutate = values.Members;
        if (typeof mutate !== 'function') throw new Error('Expected a relation mutation');
        mutate({ connect, disconnect } as never);
        return { id: 1 };
      });
    expect(Group.forNoKeyUpdate).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledWith([{ id: 'add' }]);
    expect(disconnect).toHaveBeenCalledWith([{ id: 'remove' }]);
  });
});
