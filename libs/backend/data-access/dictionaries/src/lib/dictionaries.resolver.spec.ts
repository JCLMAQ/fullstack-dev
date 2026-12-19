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
  const findMany = jest.fn<(args: unknown) => Promise<unknown>>();
  const prisma = { query: () => ({ findMany }) };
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
    expect(findMany).toHaveBeenCalledWith({
      where: { isDeleted: 0, id: { gt: 4 } },
      orderBy: { id: 'asc' },
      take: 2,
      select: {
        slug: true,
        translations: {
          select: { id: true, language: { select: { code: true } } },
        },
      },
    });
  });
  it('supports independent languages and words without translations', async () => {
    findMany.mockResolvedValue([]);
    const result = await execute(
      '{dictionaryLanguages {code} dictionaryWords {slug}}',
    );
    expect(result.errors).toBeUndefined();
    expect(findMany).toHaveBeenCalledWith({
      select: { code: true },
      orderBy: { code: 'asc' },
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { slug: true } }),
    );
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
