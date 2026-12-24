import { jest } from '@jest/globals';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GraphQLSchemaHost } from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import { graphql } from 'graphql';
import type { INestApplication } from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { DictionariesResolver } from './dictionaries.resolver';
import { DictionariesService } from './dictionaries.service';

describe('DictionariesResolver', () => {
  const findMany = jest.fn<() => Promise<object[]>>();
  const asc = jest.fn();
  const gt = jest.fn();
  const language = { select: jest.fn().mockReturnThis() };
  const translations = {
    where: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    include: jest.fn(function (this: unknown, _key: string, refine: (q: unknown) => unknown) {
      refine({ ...language, where: jest.fn().mockReturnThis() });
      return this;
    }),
  };
  const Word = {
    where: jest.fn(function (this: unknown, filter: unknown) {
      if (typeof filter === 'function') filter({ id: { gt } });
      return this;
    }),
    orderBy(order: (row: unknown) => unknown) {
      order({ id: { asc } });
      return this;
    },
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    include: jest.fn(function (this: unknown, _key: string, refine: (q: unknown) => unknown) {
      refine(translations);
      return this;
    }),
    all: findMany,
  };
  const Language = {
    orderBy(order: (row: unknown) => unknown) {
      order({ code: { asc } });
      return this;
    },
    select: jest.fn().mockReturnThis(),
    all: findMany,
  };
  const prisma = { db: { orm: { public: { Word, Language } } } };
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        GraphQLModule.forRoot<ApolloDriverConfig>({
          driver: ApolloDriver,
          autoSchemaFile: true,
        }),
      ],
      providers: [
        DictionariesResolver,
        DictionariesService,
        { provide: PrismaClientService, useValue: prisma },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function execute(source: string, req: object = { user: { sub: 'current' } }) {
    return graphql({
      schema: app.get(GraphQLSchemaHost).schema,
      source,
      contextValue: { req },
    });
  }

  it('loads one ordered page with selected nested translations in a single ORM call', async () => {
    findMany.mockResolvedValueOnce([
      { slug: 'hello', translations: [{ language: { code: 'fr' } }] },
    ]);
    const result = await execute(`{ dictionaryWords(afterId:4,take:2) {
      slug translations { language { code } definition @skip(if:true) }
    }}`);
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      dictionaryWords: [
        { slug: 'hello', translations: [{ language: { code: 'fr' } }] },
      ],
    });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(Word.where).toHaveBeenCalledWith({ isDeleted: 0 });
    expect(gt).toHaveBeenCalledWith(4);
    expect(asc).toHaveBeenCalledTimes(1);
    expect(Word.limit).toHaveBeenCalledWith(2);
    expect(Word.select).toHaveBeenCalledWith('slug');
    expect(Word.include).toHaveBeenCalledWith('translations', expect.any(Function));
    expect(translations.select).toHaveBeenCalledWith('id');
    expect(translations.include).toHaveBeenCalledWith('language', expect.any(Function));
    expect(language.select).toHaveBeenCalledWith('code');
  });
  it('supports independent languages and words without translations', async () => {
    findMany.mockResolvedValue([]);
    const result = await execute(
      '{dictionaryLanguages {code} dictionaryWords {slug}}',
    );
    expect(result.errors).toBeUndefined();
    expect(Language.select).toHaveBeenCalledWith('code');
    expect(Word.select).toHaveBeenCalledWith('slug');
    expect(Word.include).not.toHaveBeenCalled();
    expect(asc).toHaveBeenCalledTimes(2);
  });
  it('rejects invalid pages and anonymous reads', async () => {
    for (const args of ['take:501', 'take:0', 'afterId:-1']) {
      expect(
        (await execute('{dictionaryWords(' + args + ') {id}}')).errors?.[0]
          .message,
      ).toBe('Invalid pagination');
    }
    for (const field of ['dictionaryWords', 'dictionaryLanguages']) {
      expect(
        (await execute('{' + field + ' {id}}', {})).errors?.[0].message,
      ).toContain('Unauthorized');
    }
    expect(findMany).not.toHaveBeenCalled();
  });
});
