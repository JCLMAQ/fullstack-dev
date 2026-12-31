#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/160b2338575e2de5e44bf497212726c7344cd7ad883e8c1353b1dab90d4b1917/contract';
import endContract from '../../snapshots/160b2338575e2de5e44bf497212726c7344cd7ad883e8c1353b1dab90d4b1917/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d91d49f81b197c8fee8975bc8f69fdb9b72e43891f7feb6c504918bbef48aefc/contract';
import startContract from '../../snapshots/d91d49f81b197c8fee8975bc8f69fdb9b72e43891f7feb6c504918bbef48aefc/contract.json' with { type: 'json' };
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
        table: 'BillingIssuer',
        columns: [
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('paymentDays', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('revision', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('seller', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('updatedBy', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('payment_days_7ca2f3d0', sql`"paymentDays" BETWEEN 0 AND 365`),
        ],
      }),
      this.createTable({
        schema: 'billing',
        table: 'BillingProfile',
        columns: [
          col('approvedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('approvedBy', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('basis', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('buyer', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rateBps', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('revision', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('taxMode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['companyId']),
          checkExpression('vat_rate_bf5b17e6', sql`"rateBps" BETWEEN 0 AND 10000`),
        ],
      }),
      this.createTable({
        schema: 'billing',
        table: 'DocumentSeries',
        columns: [
          col('counter', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'billing',
        table: 'FiscalDocument',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', {
            notNull: true,
            default: lit('EUR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('dueAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('eventId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('grossCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('invoiceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('issuedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('netCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('number', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('originalNumber', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('snapshot', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('taxCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['number']),
          checkExpression(
            'document_kind_2151316b',
            sql`("originalNumber" IS NULL AND reason IS NULL AND "dueAt" IS NOT NULL) OR ("originalNumber" IS NOT NULL AND reason IS NOT NULL AND "dueAt" IS NULL)`,
          ),
          checkExpression(
            'document_totals_e446a246',
            sql`"netCents" >= 0 AND "taxCents" >= 0 AND "grossCents" = "netCents" + "taxCents"`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'FiscalDocument',
        constraint: 'FiscalDocument_companyId_number_key',
        columns: ['companyId', 'number'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'FiscalDocument',
        constraint: 'FiscalDocument_eventId_key',
        columns: ['eventId'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'Invoice',
        constraint: 'Invoice_companyId_id_key',
        columns: ['companyId', 'id'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'FiscalDocument',
        index: 'FiscalDocument_companyId_eventId_idx_a75d66d0',
        columns: ['companyId', 'eventId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'FiscalDocument',
        index: 'FiscalDocument_companyId_invoiceId_idx_7a999228',
        columns: ['companyId', 'invoiceId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'FiscalDocument',
        index: 'FiscalDocument_companyId_originalNumber_idx_f191878d',
        columns: ['companyId', 'originalNumber'],
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'BillingProfile',
        foreignKey: {
          name: 'BillingProfile_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'FiscalDocument',
        foreignKey: {
          name: 'FiscalDocument_companyId_eventId_fkey',
          columns: ['companyId', 'eventId'],
          references: { schema: 'billing', table: 'BillingEvent', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'FiscalDocument',
        foreignKey: {
          name: 'FiscalDocument_companyId_invoiceId_fkey',
          columns: ['companyId', 'invoiceId'],
          references: { schema: 'billing', table: 'Invoice', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'FiscalDocument',
        foreignKey: {
          name: 'FiscalDocument_companyId_originalNumber_fkey',
          columns: ['companyId', 'originalNumber'],
          references: {
            schema: 'billing',
            table: 'FiscalDocument',
            columns: ['companyId', 'number'],
          },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
