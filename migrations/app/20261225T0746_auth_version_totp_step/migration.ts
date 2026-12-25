#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/05102a4802b4523f33a6eef6de38b25db1cdb9a44f5c7bf241c9f064f02c029e/contract';
import endContract from '../../snapshots/05102a4802b4523f33a6eef6de38b25db1cdb9a44f5c7bf241c9f064f02c029e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/84bd39826570e8c1507dde83e9796e9cbd51744f5b909aad7f918ecf961e7b06/contract';
import startContract from '../../snapshots/84bd39826570e8c1507dde83e9796e9cbd51744f5b909aad7f918ecf961e7b06/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('authVersion', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('lastTotpStep', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
