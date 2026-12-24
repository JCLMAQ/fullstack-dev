import type { OperationArgs, OperationResult } from '@db/prisma/client';
import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { modelQueries, type Database, type ModelName } from './model-queries';

export const PRISMA_DB = Symbol('PRISMA_DB');

// Preserve the DTO/result inference of existing HTTP endpoints during the type migration.
type Operation = keyof ReturnType<typeof modelQueries>;
type OptionalArguments = 'findMany' | 'findFirst' | 'count';
export type ModelQueries<M extends ModelName> = {
  [O in Operation]: O extends OptionalArguments
    ? <const A extends OperationArgs<M, O> = OperationArgs<M, O>>(args?: A) => Promise<OperationResult<M, A, O>>
    : <const A extends OperationArgs<M, O>>(args: A) => Promise<OperationResult<M, A, O>>;
};
type QueryModel = <M extends ModelName>(model: M) => ModelQueries<M>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class PrismaClientService implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(PRISMA_DB) readonly db: Database) {}

  /** Compatibility for dynamic HTTP options on public models. */
  query<M extends ModelName>(model: M): ModelQueries<M> {
    return modelQueries(model, this.db) as unknown as ModelQueries<M>;
  }

  async transaction<T>(callback: (query: QueryModel, tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => callback(<M extends ModelName>(model: M) =>
      modelQueries(model, this.db, tx.orm.public as Database['orm']['public']) as unknown as ModelQueries<M>, tx));
  }

  async onModuleInit() {
    await this.db.connect();
  }

  async onModuleDestroy() {
    await this.db.close();
  }
}
