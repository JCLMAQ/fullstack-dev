import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { Agent, request } from 'node:http';
import { performance } from 'node:perf_hooks';
import { isDeepStrictEqual as same } from 'node:util';
import { Client } from 'pg';
import { parse, print } from 'graphql';
import { addTypenameToDocument } from '@apollo/client/utilities';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import {
  ClassSerializerInterceptor,
  Controller,
  Get,
  Param,
  Req,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaClientService } from '@db/prisma-client';
import { AccessTokenGuard } from '../libs/backend/iam/src/lib/authentication/guards/access-token/access-token.guard';
import { PostsController } from '../libs/backend/data-access/posts/src/lib/posts.controller';
import { PostsResolver } from '../libs/backend/data-access/posts/src/lib/posts.resolver';
import { PostsService } from '../libs/backend/data-access/posts/src/lib/posts.service';
import { PostDetailDocument } from '../libs/frontend/features/post/src/lib/services/posts.generated';

const take = 10;
const warmup = 20;
const rounds = 300;
type AuthRequest = { user: { sub: string } };

// Only registered in this process. Same service and business fields as GraphQL.
@Controller('bench')
class EquivalentReads {
  constructor(private readonly posts: PostsService) {}

  @Get('list')
  list(@Req() req: AuthRequest) {
    return this.posts.postSummaries(req.user.sub, take, 0);
  }

  @Get('detail/:id')
  detail(@Req() req: AuthRequest, @Param('id') id: string) {
    const active = { where: { isDeleted: 0 } };
    const labels = { ...active, select: { id: true, name: true } };
    return this.posts.postDetail(req.user.sub, id, {
      id: true,
      title: true,
      content: true,
      createdAt: true,
      updatedAt: true,
      numSeq: true,
      orderPost: true,
      orgId: true,
      ownerId: true,
      isPublic: true,
      published: true,
      owner: { select: { firstName: true, lastName: true } },
      Tags: labels,
      Categories: labels,
      _count: {
        select: {
          Comments: active,
          LikedBys: true,
          groups: active,
          Images: active,
          Files: active,
        },
      },
    });
  }
}

// Preserve the phase 4 document so performance comparisons keep the same fields.
const detailQuery = print(
  addTypenameToDocument(
    parse(`query PostDetail($id: ID!) {
  post(id: $id) {
    id
    title
    content
    numSeq
    orderPost
    createdAt
    updatedAt
    ownerId
    orgId
    published
    isPublic
    owner { firstName lastName }
    tags { id name }
    categories { id name }
    commentsCount
    groupsCount
    imagesCount
    filesCount
    likesCount
  }
}
`),
  ),
);
const angularQuery = print(addTypenameToDocument(PostDetailDocument));
const agent = new Agent({ keepAlive: true, maxSockets: 1 });
let calls = 0;
type Sample = {
  ms: number;
  up: number;
  down: number;
  body: number;
  sql: number;
};

function measure(url: string, token: string, operation?: object) {
  const payload = operation && JSON.stringify(operation);
  return new Promise<{ sample: Sample; data: unknown }>((resolve, reject) => {
    const start = performance.now();
    const before = calls;
    const req = request(url, {
      agent,
      method: payload ? 'POST' : 'GET',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/json',
        ...(payload && {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(payload),
        }),
      },
    });
    req.once('error', reject);
    req.setTimeout(10000, () => req.destroy(new Error('Timeout')));
    req.once('socket', (socket) => {
      const read = socket.bytesRead;
      const written = socket.bytesWritten;
      req.once('response', (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.once('error', reject);
        res.once('end', () => {
          const ms = performance.now() - start;
          const buffer = Buffer.concat(chunks);
          try {
            const json = JSON.parse(buffer.toString());
            if (res.statusCode !== 200 || json.errors || calls === before)
              throw new Error(
                'Invalid response or missing SQL trace for ' +
                  (operation ? 'GraphQL' : 'REST') +
                  ' HTTP ' +
                  res.statusCode,
              );
            resolve({
              data: operation ? json.data : json,
              sample: {
                ms,
                up: socket.bytesWritten - written,
                down: socket.bytesRead - read,
                body: buffer.length,
                sql: calls - before,
              },
            });
          } catch (error) {
            reject(error);
          }
        });
      });
    });
    req.end(payload);
  });
}

function summarize(samples: Sample[]) {
  const times = samples.map((s) => s.ms).sort((a, b) => a - b);
  const mean = (key: keyof Sample) =>
    Math.round(samples.reduce((sum, s) => sum + s[key], 0) / samples.length);
  return {
    n: times.length,
    p50: +times[Math.ceil(times.length * 0.5) - 1].toFixed(2),
    p95: +times[Math.ceil(times.length * 0.95) - 1].toFixed(2),
    requestBytes: mean('up'),
    responseBytes: mean('down'),
    jsonBytes: mean('body'),
    totalBytes: mean('up') + mean('down'),
    sql: [...new Set(samples.map((s) => s.sql))].join(','),
  };
}

async function run() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL missing');
  const db = new URL(connectionString);
  if (
    !['localhost', '127.0.0.1'].includes(db.hostname) ||
    [...db.searchParams.keys()].some((k) => k !== 'schema')
  )
    throw new Error('Local PostgreSQL only');
  process.env.PGOPTIONS =
    '-c default_transaction_read_only=on -c statement_timeout=5000';
  const client = new Client({ connectionString });
  await client.connect();
  const inputs = await (async () => {
    try {
      assert.equal(
        (await client.query('SHOW transaction_read_only')).rows[0]
          .transaction_read_only,
        'on',
      );
      return (
        await client.query<{ ownerId: string; id: string }>(
          `
        SELECT "ownerId", id FROM (
          SELECT "ownerId", id, count(*) OVER (PARTITION BY "ownerId") AS n,
            row_number() OVER (PARTITION BY "ownerId" ORDER BY "createdAt" DESC, id) AS pos
          FROM "Post" WHERE "isDeleted" = 0
        ) p WHERE n = $1 AND pos = 1 ORDER BY "ownerId" LIMIT 20`,
          [take],
        )
      ).rows;
    } finally {
      await client.end();
    }
  })();
  if (!inputs.length)
    throw new Error('No local owner with exactly 10 active posts');
  const moduleRef = await Test.createTestingModule({
    imports: [
      GraphQLModule.forRoot<ApolloDriverConfig>({
        driver: ApolloDriver,
        autoSchemaFile: true,
        useGlobalPrefix: true,
        playground: false,
      }),
    ],
    controllers: [PostsController, EquivalentReads],
    providers: [PrismaClientService, PostsService, PostsResolver],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  const config = {
    secret: randomBytes(32).toString('hex'),
    audience: 'bench',
    issuer: 'bench',
    accessTokenTtl: 300,
    refreshTokenTtl: 300,
  };
  const jwt = new JwtService({ secret: config.secret });
  app.useGlobalGuards(new AccessTokenGuard(jwt, config));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  const original = Client.prototype.query;
  try {
    await app.listen(0, '127.0.0.1');
    const base = (await app.getUrl()) + '/api';
    // Single sequential client. Count driver calls without recording SQL or data.
    Client.prototype.query = new Proxy(original, {
      apply(target, self, args) {
        calls++;
        return Reflect.apply(target, self, args);
      },
    });
    const results: Record<string, Sample[]> = {};
    for (let i = 0; i < warmup + rounds; i++) {
      const { id, ownerId } = inputs[i % inputs.length];
      const token = jwt.sign(
        { sub: ownerId },
        { issuer: config.issuer, audience: config.audience, expiresIn: 300 },
      );
      const cases = {
        restList: () =>
          measure(
            base + '/posts?take=10&ownerId=' + encodeURIComponent(ownerId),
            token,
          ),
        projectedList: () => measure(base + '/bench/list', token),
        graphqlList: () =>
          measure(base + '/graphql', token, {
            operationName: 'Posts',
            query:
              'query Posts { posts(take: 10) { id title createdAt __typename } }',
          }),
        restDetail: () =>
          measure(base + '/posts/' + encodeURIComponent(id), token),
        projectedDetail: () =>
          measure(base + '/bench/detail/' + encodeURIComponent(id), token),
        graphqlMinimal: () =>
          measure(base + '/graphql', token, {
            operationName: 'Minimal',
            variables: { id },
            query:
              'query Minimal($id: ID!) { post(id: $id) { id title __typename } }',
          }),
        graphqlAngular: () =>
          measure(base + '/graphql', token, {
            operationName: 'PostDetail',
            variables: { id },
            query: angularQuery,
          }),
        graphqlDetail: () =>
          measure(base + '/graphql', token, {
            operationName: 'PostDetail',
            variables: { id },
            query: detailQuery,
          }),
      };
      const entries = Object.entries(cases);
      const offset = (i + Math.floor(i / inputs.length)) % entries.length;
      const values: Record<string, unknown> = {};
      for (const [name, execute] of [
        ...entries.slice(offset),
        ...entries.slice(0, offset),
      ]) {
        const { sample, data } = await execute();
        if (i >= warmup) (results[name] ??= []).push(sample);
        values[name] = JSON.parse(
          JSON.stringify(data, (k, v) => (k === '__typename' ? undefined : v)),
        );
      }
      type Summary = { id: string; title: string; createdAt: string };
      const byId = (a: Summary, b: Summary) => a.id.localeCompare(b.id);
      const list = (values.graphqlList as { posts: Summary[] }).posts;
      const post = (values.graphqlDetail as { post: Record<string, unknown> })
        .post;
      const { tags, categories, ...common } = post;
      assert(
        Array.isArray(tags) &&
          Array.isArray(categories) &&
          same(values.graphqlAngular, {
            post: {
              ...common,
              tagsCount: tags.length,
              categoriesCount: categories.length,
            },
          }),
        'Angular counters mismatch',
      );
      // Do not print record contents, even on a mismatch.
      const raw = values.restDetail as Record<string, unknown>;
      const summaries = (values.restList as Summary[])
        .map(({ id, title, createdAt }) => ({ id, title, createdAt }))
        .sort(byId);
      assert(
        list.length === take &&
          same(list, values.projectedList) &&
          same(summaries, [...list].sort(byId)),
        'List mismatch',
      );
      assert(
        same(values.graphqlMinimal, { post: { id, title: raw.title } }),
        'Minimal mismatch',
      );
      assert(
        post?.id === id &&
          same(post, values.projectedDetail) &&
          Object.keys(raw).every(
            (k) =>
              k === 'isDeleted' || k === 'isDeletedDT' || same(raw[k], post[k]),
          ),
        'Detail mismatch',
      );
    }
    console.log({ owners: inputs.length, warmup, rounds });
    console.table(
      Object.fromEntries(
        Object.entries(results).map(([name, samples]) => [
          name,
          summarize(samples),
        ]),
      ),
    );
  } finally {
    Client.prototype.query = original;
    agent.destroy();
    await app.close();
  }
}
void run();
