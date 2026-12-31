#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/160b2338575e2de5e44bf497212726c7344cd7ad883e8c1353b1dab90d4b1917/contract';
import startContract from '../../snapshots/160b2338575e2de5e44bf497212726c7344cd7ad883e8c1353b1dab90d4b1917/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/abd145d48543591e4afb590aa0288e49ab86623d7bf71655b7e40ffad2f25360/contract';
import endContract from '../../snapshots/abd145d48543591e4afb590aa0288e49ab86623d7bf71655b7e40ffad2f25360/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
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
        table: 'PaymentAttempt',
        columns: [
          col('amountCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('eventId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('intentId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('invoiceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('provider', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('providerId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'sandbox_operation_0399f39b',
            sql`"amountCents" > 0 AND kind IN ('PAY','REFUND') AND provider IN ('LOCAL','STRIPE_TEST') AND status IN ('PENDING','SUCCEEDED','FAILED','EXPIRED')`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'billing',
        table: 'Subscription',
        column: col('collectionHold', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
      this.addColumn({
        schema: 'billing',
        table: 'Subscription',
        column: col('graceDays', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addUnique({
        schema: 'billing',
        table: 'PaymentAttempt',
        constraint: 'PaymentAttempt_eventId_key',
        columns: ['eventId'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'PaymentAttempt',
        constraint: 'PaymentAttempt_providerId_key',
        columns: ['providerId'],
      }),
      this.addCheckConstraint({
        schema: 'billing',
        table: 'Subscription',
        constraint: 'grace_policy_afc691a6',
        expression: sql`"graceDays" BETWEEN 0 AND 90`,
      }),
      this.createIndex({
        schema: 'billing',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_companyId_eventId_idx_a75d66d0',
        columns: ['companyId', 'eventId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_companyId_invoiceId_idx_7a999228',
        columns: ['companyId', 'invoiceId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'PaymentAttempt',
        index: 'PaymentAttempt_status_createdAt_idx_58610442',
        columns: ['status', 'createdAt'],
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'PaymentAttempt',
        foreignKey: {
          name: 'PaymentAttempt_companyId_eventId_fkey',
          columns: ['companyId', 'eventId'],
          references: { schema: 'billing', table: 'BillingEvent', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'PaymentAttempt',
        foreignKey: {
          name: 'PaymentAttempt_companyId_invoiceId_fkey',
          columns: ['companyId', 'invoiceId'],
          references: { schema: 'billing', table: 'Invoice', columns: ['companyId', 'id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
