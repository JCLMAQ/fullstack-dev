import { Auth, AuthType, Roles } from '@be/iam';
import { Role } from '@db/prisma';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  OnModuleDestroy,
  Post,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { serializeError } from '@prisma/studio-core/data/bff';
import { createPostgresJSExecutor } from '@prisma/studio-core/data/postgresjs';
import postgres from 'postgres';
import { z } from 'zod';

const query = z.object({
  sql: z.string().min(1),
  parameters: z.array(z.unknown()),
});
const schema = z.string().optional();
const studioRequest = z.discriminatedUnion('procedure', [
  z.object({ procedure: z.literal('query'), query, schema }),
  z.object({ procedure: z.literal('sequence'), sequence: z.tuple([query, query]), schema }),
  z.object({ procedure: z.literal('transaction'), queries: z.array(query), schema }),
  z.object({
    procedure: z.literal('sql-lint'),
    sql: z.string(),
    schema,
    schemaVersion: z.string().optional(),
  }),
]);

function serializeResult<T>([error, result]: [Error] | [null, T]) {
  return error ? [serializeError(error)] : [null, result];
}

@ApiExcludeController()
@Auth(AuthType.Bearer)
@Roles(Role.SUPERADMIN)
@Controller('studio')
export class PrismaStudioController implements OnModuleDestroy {
  private connection?: ReturnType<typeof postgres>;
  private executor?: ReturnType<typeof createPostgresJSExecutor>;

  @Get()
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  checkAccess(): void {
    this.getDatabaseUrl();
  }

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async execute(@Body() body: unknown) {
    const databaseUrl = this.getDatabaseUrl();
    const parsed = studioRequest.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Invalid Prisma Studio request');
    }

    this.connection ??= postgres(databaseUrl);
    const executor = (this.executor ??= createPostgresJSExecutor(this.connection));
    const request = parsed.data;
    const options = { schema: request.schema };

    switch (request.procedure) {
      case 'query':
        return serializeResult(await executor.execute(request.query, options));
      case 'sequence': {
        const [first, second] = request.sequence;
        const result = await executor.execute(first, options);
        if (result[0]) {
          return [serializeResult(result)];
        }
        return [serializeResult(result), serializeResult(await executor.execute(second, options))];
      }
      case 'transaction':
        return serializeResult(await executor.executeTransaction!(request.queries, options));
      case 'sql-lint':
        return serializeResult(await executor.lintSql!(request));
    }
  }

  private getDatabaseUrl(): string {
    const url = process.env['PRISMA_STUDIO_DATABASE_URL'];
    if (!url) {
      throw new NotFoundException();
    }
    return url;
  }

  async onModuleDestroy() {
    await this.connection?.end({ timeout: 5 });
  }
}
