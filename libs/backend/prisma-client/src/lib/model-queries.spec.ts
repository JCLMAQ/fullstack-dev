import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { modelWrite } from './model-query-input';
import { modelQueries, type Database } from './model-queries';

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

  it('uses the single-row terminals for update, existing upsert and delete', async () => {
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
    const db = { orm: { public: { Word: root } } } as unknown as Database;
    const words = modelQueries('Word', async () => db, db.orm.public);

    await expect(words.update({ where, data })).resolves.toEqual(row);
    await expect(words.upsert({ where, update: data, create: row })).resolves.toEqual(row);
    await expect(words.delete({ where })).resolves.toEqual(row);
    expect(root.updateFirst).toHaveBeenCalledTimes(2);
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
