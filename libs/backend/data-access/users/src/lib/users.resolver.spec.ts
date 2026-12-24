import { jest } from '@jest/globals';
import { and } from '@prisma/orm-postgres/orm-client';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GraphQLSchemaHost } from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import { graphql } from 'graphql';
import type { INestApplication } from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

describe('UsersResolver', () => {
  const findFirst = jest.fn<() => Promise<object | null>>();
  const active = jest.fn(() => and());
  const asc = jest.fn();
  const orgs = {
    where(predicate: (row: unknown) => unknown) {
      predicate({ isDeleted: { eq: active } });
      return this;
    },
    orderBy(order: (row: unknown, context: object) => unknown) {
      order({ name: { asc } }, {});
      return this;
    },
    select: jest.fn().mockReturnThis(),
  };
  const User = {
    where: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    include: jest.fn(function (this: unknown, _key: string, refine: (q: unknown) => unknown) {
      refine(orgs);
      return this;
    }),
    first: findFirst,
  };
  const prisma = { db: { orm: { public: { User } } } };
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
        UsersResolver,
        UsersService,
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

  it('only reads active memberships of the JWT subject and requested fields', async () => {
    findFirst.mockResolvedValueOnce({
      id: 'current',
      Orgs: [{ name: 'Example' }],
    });
    const result = await execute('{viewer {id organizations { label:name }}}');
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      viewer: { id: 'current', organizations: [{ label: 'Example' }] },
    });
    expect(User.where).toHaveBeenCalledWith({ id: 'current', isDeleted: 0, isSuspended: null });
    expect(User.select).toHaveBeenCalledWith('id');
    expect(User.include).toHaveBeenCalledWith('Orgs', expect.any(Function));
    expect(active).toHaveBeenCalledWith(0);
    expect(asc).toHaveBeenCalledWith({ nulls: 'last' });
    expect(orgs.select).toHaveBeenCalledWith('name');
  });
  it('does not load organizations for a profile-only query', async () => {
    findFirst.mockResolvedValueOnce(null);
    const result = await execute('{viewer {nickName}}');
    expect(result.data).toEqual({ viewer: null });
    expect(User.select).toHaveBeenCalledWith('nickName');
    expect(User.include).not.toHaveBeenCalled();
  });
  it('rejects anonymous access, arbitrary ids and private fields', async () => {
    for (const source of [
      '{viewer {id}}',
      '{viewer(id:"other") {id}}',
      '{viewer {passWordFaker}}',
    ]) {
      const result = await execute(source, {});
      expect(result.errors).toBeDefined();
    }
    expect(findFirst).not.toHaveBeenCalled();
  });
});
