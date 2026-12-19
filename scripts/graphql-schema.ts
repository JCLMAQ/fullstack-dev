import 'reflect-metadata';
import { DictionariesResolver } from '../libs/backend/data-access/dictionaries/src/lib/dictionaries.resolver';
import { UsersResolver } from '../libs/backend/data-access/users/src/lib/users.resolver';
import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { printSchema } from 'graphql';
import { writeFileSync } from 'node:fs';
import { PostsResolver } from '../libs/backend/data-access/posts/src/lib/posts.resolver';

async function generateSchema() {
  const app = await NestFactory.createApplicationContext(
    GraphQLSchemaBuilderModule,
    { logger: false },
  );
  try {
    const schema = await app
      .get(GraphQLSchemaFactory)
      .create([PostsResolver, DictionariesResolver, UsersResolver]);
    writeFileSync('schema.graphql', printSchema(schema) + '\n');
  } finally {
    await app.close();
  }
}

void generateSchema();
