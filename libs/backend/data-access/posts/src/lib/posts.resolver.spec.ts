import { jest } from '@jest/globals';
import { and } from '@prisma/orm-postgres/orm-client';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GraphQLSchemaHost } from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import { graphql } from 'graphql';
import type { INestApplication } from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { PostsResolver } from './posts.resolver';
import { PostsService } from './posts.service';

describe('PostsResolver', () => {
  const findFirst = jest.fn<() => Promise<object | null>>();
  const findMany = jest.fn<() => Promise<object[]>>();
  const active = jest.fn(() => and());
  const branch = () => ({
    select: jest.fn().mockReturnThis(),
    where: jest.fn(function (this: unknown, predicate: (row: unknown) => unknown) {
      predicate({ isDeleted: { eq: active } });
      return this;
    }),
    count: jest.fn(),
    combine: jest.fn(),
  });
  const relations = new Map<string, ReturnType<typeof branch>>();
  const Post = {
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    include: jest.fn(function (this: unknown, key: string, refine: (q: unknown) => unknown) {
      const relation = branch();
      relations.set(key, relation);
      refine(relation);
      return this;
    }),
    first: findFirst,
    all: findMany,
  };
  const prisma = { db: { orm: { public: { Post } } } };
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
    relations.clear();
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
    expect(Post.where).toHaveBeenCalledWith({ ownerId: 'owner', id: 'p', isDeleted: 0 });
    expect(Post.where).toHaveBeenCalledWith({ ownerId: 'owner', isDeleted: 0 });
    expect(Post.limit).toHaveBeenCalledWith(5);
    expect(Post.offset).toHaveBeenCalledWith(10);
    expect(Post.select).toHaveBeenCalledWith('id', 'title');
    expect(Post.select).toHaveBeenCalledWith('title');
    expect(Post.include).not.toHaveBeenCalled();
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
      Comments: 2,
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
    expect(Post.select).toHaveBeenCalledWith('id');
    expect([...relations.keys()]).toEqual(['owner', 'Comments']);
    expect(relations.get('owner')?.select).toHaveBeenCalledWith('firstName', 'lastName');
    expect(relations.get('Comments')?.count).toHaveBeenCalledTimes(1);
    expect(active).toHaveBeenCalledWith(0);
  });

  it('counts active labels without loading their rows', async () => {
    findFirst.mockResolvedValueOnce({ Tags: 2, Categories: 0 });
    const result = await execute(
      '{ post(id:"p") { tagsCount categoriesCount } }',
    );
    expect(result.errors).toBeUndefined();
    expect(result.data?.['post']).toEqual({ tagsCount: 2, categoriesCount: 0 });
    for (const key of ['Tags', 'Categories']) {
      expect(relations.get(key)?.count).toHaveBeenCalledTimes(1);
      expect(relations.get(key)?.select).not.toHaveBeenCalled();
    }
    expect(active).toHaveBeenCalledTimes(2);
    expect(active).toHaveBeenCalledWith(0);
  });

  it('projects labels and maps counts without selecting extra owner data', async () => {
    findFirst.mockResolvedValueOnce({
      Tags: [{ name: 'Nx' }],
      Categories: [],
      Comments: 2, LikedBys: 3, groups: 1, Images: 2, Files: 0,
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
    expect(Post.select).toHaveBeenCalledWith('id');
    expect(relations.has('owner')).toBe(false);
    expect(relations.get('Tags')?.select).toHaveBeenCalledWith('name');
    expect(relations.get('Categories')?.select).toHaveBeenCalledWith('id');
    for (const key of ['Comments', 'LikedBys', 'groups', 'Images', 'Files']) {
      expect(relations.get(key)?.count).toHaveBeenCalledTimes(1);
    }
    expect(relations.get('LikedBys')?.where).not.toHaveBeenCalled();
    expect(active.mock.calls).toEqual(Array(6).fill([0]));
  });

  it('keeps label rows and counts when both are selected', async () => {
    findFirst.mockResolvedValueOnce({ Tags: { rows: [{ name: 'Nx' }], count: 1 } });
    const result = await execute('{post(id:"p") {tags {name} tagsCount}}');
    expect(result.errors).toBeUndefined();
    expect(result.data?.['post']).toEqual({ tags: [{ name: 'Nx' }], tagsCount: 1 });
    expect(relations.get('Tags')?.combine).toHaveBeenCalledTimes(1);
  });
});
