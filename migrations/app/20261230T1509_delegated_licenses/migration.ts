#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6fcb58f26b9cd383fd46863f897e9dbfd1a2912cfdb792856698abce77c6ff2c/contract';
import startContract from '../../snapshots/6fcb58f26b9cd383fd46863f897e9dbfd1a2912cfdb792856698abce77c6ff2c/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ee00740d8b8313dcc24ccde36e92aa372616b3d1d97b26c1072d8f594a7352be/contract';
import endContract from '../../snapshots/ee00740d8b8313dcc24ccde36e92aa372616b3d1d97b26c1072d8f594a7352be/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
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
        table: 'SeatQuota',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('seats', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('structureId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['structureId']),
          checkExpression('quota_nonnegative_a9a1f653', sql`seats >= 0`),
        ],
      }),
      this.addColumn({
        schema: 'billing',
        table: 'License',
        column: col('expiresAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'License',
        column: col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'License',
        column: col('structureId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'Subscription',
        column: col('exemptLimit', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'Subscription',
        column: col('guestLimit', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'Subscription',
        column: col('maxFreeDays', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'billing',
        table: 'License',
        constraint: 'license_terms_673dde9f',
        expression: sql`(category = 'PAID' AND "expiresAt" IS NULL) OR (category <> 'PAID' AND "expiresAt" IS NOT NULL AND "expiresAt" > "assignedAt" AND reason IS NOT NULL AND length(trim(reason)) > 0 AND "structureId" IS NULL)`,
      }),
      this.addCheckConstraint({
        schema: 'billing',
        table: 'Subscription',
        constraint: 'free_limits_91ecb62f',
        expression: sql`"guestLimit" >= 0 AND "exemptLimit" >= 0 AND "maxFreeDays" >= 0`,
      }),
      this.createIndex({
        schema: 'billing',
        table: 'License',
        index: 'License_companyId_structureId_idx_b99b6b91',
        columns: ['companyId', 'structureId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'SeatQuota',
        index: 'SeatQuota_companyId_idx_33acc5ed',
        columns: ['companyId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'SeatQuota',
        index: 'SeatQuota_companyId_structureId_idx_b99b6b91',
        columns: ['companyId', 'structureId'],
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'License',
        foreignKey: {
          name: 'License_companyId_structureId_fkey',
          columns: ['companyId', 'structureId'],
          references: { schema: 'organization', table: 'Structure', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'SeatQuota',
        foreignKey: {
          name: 'SeatQuota_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'billing', table: 'Subscription', columns: ['companyId'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'SeatQuota',
        foreignKey: {
          name: 'SeatQuota_companyId_structureId_fkey',
          columns: ['companyId', 'structureId'],
          references: { schema: 'organization', table: 'Structure', columns: ['companyId', 'id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
