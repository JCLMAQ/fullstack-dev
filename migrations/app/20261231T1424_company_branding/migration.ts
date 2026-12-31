#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/06cbdafcf6d5130810c5b233685ca42b0cd664d13bdb6c6465868804555759e5/contract';
import endContract from '../../snapshots/06cbdafcf6d5130810c5b233685ca42b0cd664d13bdb6c6465868804555759e5/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/13a5cbbeda603c92bf3d2765919ee64619f5f4574c1b3bb2c486cc8f81ef3b38/contract';
import startContract from '../../snapshots/13a5cbbeda603c92bf3d2765919ee64619f5f4574c1b3bb2c486cc8f81ef3b38/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'organization',
        table: 'CompanyBranding',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('logo', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('theme', 'json', { codecRef: { codecId: 'pg/json@1' } }),
        ],
        constraints: [primaryKey(['companyId'])],
      }),
      this.addForeignKey({
        schema: 'organization',
        table: 'CompanyBranding',
        foreignKey: {
          name: 'CompanyBranding_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
