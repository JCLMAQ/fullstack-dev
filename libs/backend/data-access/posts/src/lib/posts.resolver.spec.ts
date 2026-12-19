import { jest } from '@jest/globals';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GraphQLSchemaHost } from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import { graphql } from 'graphql';
import type { INestApplication } from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { PostsResolver } from './posts.resolver';
import { PostsService } from './posts.service';

describe('PostsResolver', () => {
  const findFirst = jest.fn<(args: unknown) => Promise<unknown>>();
  const findMany = jest.fn<(args: unknown) => Promise<unknown>>();
  const prisma = { query: () => ({ findFirst, findMany }) };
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
        PostsResolver,
        PostsService,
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

  function execute(
    source: string,
    variableValues = {},
    req = { user: { sub: 'owner' } },
  ) {
    return graphql({
      schema: app.get(GraphQLSchemaHost).schema,
      source,
      variableValues,
      contextValue: { req },
    });
  }

  it('scopes both reads and omits unrequested columns and relations', async () => {
    findFirst.mockResolvedValueOnce(null);
    findMany.mockResolvedValueOnce([{ title: 'Test' }]);
    const result = await execute(`{
      post(id:"p") { id title }
      posts(take:5, skip:10) { label:title }
    }`);
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({ post: null, posts: [{ label: 'Test' }] });
    expect(findFirst).toHaveBeenCalledWith({
      where: { ownerId: 'owner', id: 'p', isDeleted: 0 },
      select: { id: true, title: true },
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: 'owner', isDeleted: 0 },
        take: 5,
        skip: 10,
        select: { title: true },
      }),
    );
  });

  it('rejects missing identities and invalid pagination before querying', async () => {
    const result = await execute(
      '{ post(id:"p") { id } }',
      {},
      { user: { sub: '' } },
    );
    expect(result.errors?.[0].message).toContain('Unauthorized');
    for (const args of ['take:101', 'skip:-1']) {
      const invalid = await execute('{ posts(' + args + ') { id } }');
      expect(invalid.errors?.[0].message).toBe('Invalid pagination');
    }
    expect(findFirst).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });

  it('merges aliases and fragments while honoring conditional selections', async () => {
    findFirst.mockResolvedValueOnce({
      owner: { firstName: 'A', lastName: 'B' },
      _count: { Comments: 2 },
    });
    const result = await execute(
      `
      query Read($show:Boolean!) {
        post(id:"p") { a:owner { firstName } ...Fields tags @skip(if:$show) { id } }
        post(id:"p") { ... on Post { b:owner { lastName } } }
      }
      fragment Fields on Post {
        total:commentsCount @include(if:$show)
        likesCount @include(if:false)
      }
    `,
      { show: true },
    );
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      post: { a: { firstName: 'A' }, b: { lastName: 'B' }, total: 2 },
    });
    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          owner: { select: { firstName: true, lastName: true } },
          _count: { select: { Comments: { where: { isDeleted: 0 } } } },
        },
      }),
    );
  });

  it('counts active labels without loading their rows', async () => {
    findFirst.mockResolvedValueOnce({ _count: { Tags: 2, Categories: 0 } });
    const result = await execute(
      '{ post(id:"p") { tagsCount categoriesCount } }',
    );
    expect(result.errors).toBeUndefined();
    expect(result.data?.['post']).toEqual({ tagsCount: 2, categoriesCount: 0 });
    const active = { where: { isDeleted: 0 } };
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          _count: { select: { Tags: active, Categories: active } },
        },
      }),
    );
  });

  it('projects labels and maps counts without selecting extra owner data', async () => {
    findFirst.mockResolvedValueOnce({
      Tags: [{ name: 'Nx' }],
      Categories: [],
      _count: { Comments: 2, LikedBys: 3, groups: 1, Images: 2, Files: 0 },
    });
    const result = await execute(`{post(id:"p") {
      tags { name } categories { id } commentsCount likesCount groupsCount imagesCount filesCount
    }}`);
    expect(result.errors).toBeUndefined();
    expect(result.data?.['post']).toEqual({
      tags: [{ name: 'Nx' }],
      categories: [],
      commentsCount: 2,
      likesCount: 3,
      groupsCount: 1,
      imagesCount: 2,
      filesCount: 0,
    });
    const active = { where: { isDeleted: 0 } };
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          Tags: { ...active, select: { name: true } },
          Categories: { ...active, select: { id: true } },
          _count: {
            select: {
              Comments: active,
              LikedBys: true,
              groups: active,
              Images: active,
              Files: active,
            },
          },
        },
      }),
    );
  });
});
