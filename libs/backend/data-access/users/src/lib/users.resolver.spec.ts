import { jest } from '@jest/globals';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule, GraphQLSchemaHost } from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import { graphql } from 'graphql';
import type { INestApplication } from '@nestjs/common';
import { PrismaClientService } from '@db/prisma-client';
import { UsersResolver } from './users.resolver';
import { UsersService } from './users.service';

describe('UsersResolver', () => {
  const findFirst = jest.fn<(args: unknown) => Promise<unknown>>();
  const prisma = { query: () => ({ findFirst }) };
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
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'current', isDeleted: 0, isSuspended: null },
      select: {
        id: true,
        Orgs: {
          where: { isDeleted: 0 },
          orderBy: { name: 'asc' },
          select: { name: true },
        },
      },
    });
  });
  it('does not load organizations for a profile-only query', async () => {
    findFirst.mockResolvedValueOnce(null);
    const result = await execute('{viewer {nickName}}');
    expect(result.data).toEqual({ viewer: null });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ select: { nickName: true } }),
    );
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
