#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/05102a4802b4523f33a6eef6de38b25db1cdb9a44f5c7bf241c9f064f02c029e/contract';
import startContract from '../../snapshots/05102a4802b4523f33a6eef6de38b25db1cdb9a44f5c7bf241c9f064f02c029e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/6fcb58f26b9cd383fd46863f897e9dbfd1a2912cfdb792856698abce77c6ff2c/contract';
import endContract from '../../snapshots/6fcb58f26b9cd383fd46863f897e9dbfd1a2912cfdb792856698abce77c6ff2c/contract.json' with { type: 'json' };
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
      this.createSchema({ schema: 'billing' }),
      this.createTable({
        schema: 'billing',
        table: 'BillingEvent',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('actorId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('detail', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'billing',
        table: 'Invoice',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', {
            notNull: true,
            default: lit('EUR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('eventId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('issuedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('line', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('totalCents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('invoice_total_192983b0', sql`"totalCents" >= 0`),
        ],
      }),
      this.createTable({
        schema: 'billing',
        table: 'License',
        columns: [
          col('assignedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('category', 'text', {
            notNull: true,
            default: lit('PAID'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('membershipId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('revokedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['membershipId']),
          checkExpression('license_category_f059f7ec', sql`category IN ('PAID','GUEST','EXEMPT')`),
        ],
      }),
      this.createTable({
        schema: 'billing',
        table: 'Price',
        columns: [
          col('cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('currency', 'text', {
            notNull: true,
            default: lit('EUR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('cycle', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('features', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('plan', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('publishedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('publishedBy', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'price_terms_09ddf21c',
            sql`cents > 0 AND currency = 'EUR' AND cycle IN ('MONTH', 'YEAR')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'billing',
        table: 'Subscription',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ends', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('graceUntil', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('nextPriceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('nextSeats', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('priceId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('revision', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('seats', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('starts', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['companyId']),
          checkExpression(
            'renewal_terms_7fba8933',
            sql`("nextSeats" IS NULL) = ("nextPriceId" IS NULL) AND ("nextSeats" IS NULL OR "nextSeats" > 0)`,
          ),
          checkExpression(
            'subscription_terms_76895dff',
            sql`seats > 0 AND ends > starts AND status IN ('TRIAL','ACTIVE','PAST_DUE','SUSPENDED','CANCELLED','EXPIRED')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'BillingEvent',
        constraint: 'BillingEvent_companyId_id_key',
        columns: ['companyId', 'id'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'BillingEvent',
        constraint: 'BillingEvent_companyId_requestId_key',
        columns: ['companyId', 'requestId'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'Invoice',
        constraint: 'Invoice_eventId_key',
        columns: ['eventId'],
      }),
      this.addUnique({
        schema: 'billing',
        table: 'Price',
        constraint: 'Price_plan_cycle_publishedAt_key',
        columns: ['plan', 'cycle', 'publishedAt'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'BillingEvent',
        index: 'BillingEvent_companyId_idx_33acc5ed',
        columns: ['companyId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'Invoice',
        index: 'Invoice_companyId_eventId_idx_a75d66d0',
        columns: ['companyId', 'eventId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'License',
        index: 'License_companyId_idx_33acc5ed',
        columns: ['companyId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'License',
        index: 'License_companyId_membershipId_idx_10eaf74e',
        columns: ['companyId', 'membershipId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'Subscription',
        index: 'Subscription_nextPriceId_idx_e6a2a86e',
        columns: ['nextPriceId'],
      }),
      this.createIndex({
        schema: 'billing',
        table: 'Subscription',
        index: 'Subscription_priceId_idx_e03a0f79',
        columns: ['priceId'],
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'BillingEvent',
        foreignKey: {
          name: 'BillingEvent_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'Invoice',
        foreignKey: {
          name: 'Invoice_companyId_eventId_fkey',
          columns: ['companyId', 'eventId'],
          references: { schema: 'billing', table: 'BillingEvent', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'License',
        foreignKey: {
          name: 'License_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'billing', table: 'Subscription', columns: ['companyId'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'License',
        foreignKey: {
          name: 'License_companyId_membershipId_fkey',
          columns: ['companyId', 'membershipId'],
          references: { schema: 'iam', table: 'Membership', columns: ['companyId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'Subscription',
        foreignKey: {
          name: 'Subscription_nextPriceId_fkey',
          columns: ['nextPriceId'],
          references: { schema: 'billing', table: 'Price', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'Subscription',
        foreignKey: {
          name: 'Subscription_priceId_fkey',
          columns: ['priceId'],
          references: { schema: 'billing', table: 'Price', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'billing',
        table: 'Subscription',
        foreignKey: {
          name: 'Subscription_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
