import type { Prisma, PrismaClient } from '../../../../prisma/src/lib/generated/prisma/client';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createPrisma8Client } from '../../../../prisma/src/lib/prisma8-client';
import { modelQueries, type Database, type ModelName } from './model-queries';

const connectionString = process.env['DATABASE_URL'] || 'postgresql://postgres:password@localhost:5432/postgres';

// Preserve the DTO/result inference of existing HTTP endpoints during the type migration.
type Operation = keyof ReturnType<typeof modelQueries>;
type Delegate<M extends ModelName> = PrismaClient[Uncapitalize<M> & keyof PrismaClient];
type OptionalArguments = 'findMany' | 'findFirst' | 'count';
export type ModelQueries<M extends ModelName> = {
  [O in Operation]: O extends OptionalArguments
    ? <A extends Prisma.Args<Delegate<M>, O> = Prisma.Args<Delegate<M>, O>>(args?: A) => Promise<Prisma.Result<Delegate<M>, A, O>>
    : <A extends Prisma.Args<Delegate<M>, O>>(args: A) => Promise<Prisma.Result<Delegate<M>, A, O>>;
};
type QueryModel = <M extends ModelName>(model: M) => ModelQueries<M>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class PrismaClientService implements OnModuleInit, OnModuleDestroy {
  private prisma8Client?: ReturnType<typeof createPrisma8Client>;

  getPrisma8() {
    this.prisma8Client ??= createPrisma8Client(connectionString).catch((error: unknown) => {
      this.prisma8Client = undefined;
      throw error;
    });
    return this.prisma8Client;
  }

  query<M extends ModelName>(model: M): ModelQueries<M> {
    return modelQueries(model, () => this.getPrisma8()) as unknown as ModelQueries<M>;
  }

  async transaction<T>(callback: (query: QueryModel, tx: Transaction) => Promise<T>): Promise<T> {
    const db = await this.getPrisma8();
    return db.transaction((tx) => callback(<M extends ModelName>(model: M) =>
      modelQueries(model, () => this.getPrisma8(), tx.orm.public as Database['orm']['public']) as unknown as ModelQueries<M>, tx));
  }

  async onModuleInit() {
    const db = await this.getPrisma8();
    await db.connect();
  }

  async onModuleDestroy() {
    await this.prisma8Client?.then((client) => client.close(), () => undefined);
  }
}
