#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/d91d49f81b197c8fee8975bc8f69fdb9b72e43891f7feb6c504918bbef48aefc/contract';
import endContract from '../../snapshots/d91d49f81b197c8fee8975bc8f69fdb9b72e43891f7feb6c504918bbef48aefc/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ee00740d8b8313dcc24ccde36e92aa372616b3d1d97b26c1072d8f594a7352be/contract';
import startContract from '../../snapshots/ee00740d8b8313dcc24ccde36e92aa372616b3d1d97b26c1072d8f594a7352be/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'billing',
        table: 'BillingNotification',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('membershipId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('message', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('permission', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('readAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('sendAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('sentAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('source', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'BillingNotification',
        constraint: 'BillingNotification_membershipId_source_key',
        columns: ['membershipId', 'source'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'BillingNotification',
        index: 'BillingNotification_companyId_membershipId_idx_10eaf74e',
        columns: ['companyId', 'membershipId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'BillingNotification',
        index: 'BillingNotification_sendAfter_idx_969e35d6',
        columns: ['sendAfter'],
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'BillingNotification',
        foreignKey: {
          name: 'BillingNotification_companyId_membershipId_fkey',
          columns: ['companyId', 'membershipId'],
          references: { schema: 'iam', table: 'Membership', columns: ['companyId', 'id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
