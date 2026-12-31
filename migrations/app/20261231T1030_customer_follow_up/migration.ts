#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/13a5cbbeda603c92bf3d2765919ee64619f5f4574c1b3bb2c486cc8f81ef3b38/contract';
import endContract from '../../snapshots/13a5cbbeda603c92bf3d2765919ee64619f5f4574c1b3bb2c486cc8f81ef3b38/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/abd145d48543591e4afb590aa0288e49ab86623d7bf71655b7e40ffad2f25360/contract';
import startContract from '../../snapshots/abd145d48543591e4afb590aa0288e49ab86623d7bf71655b7e40ffad2f25360/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'platform',
        table: 'CustomerContact',
        columns: [
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('position', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'customer_contact_channel_b28e49a7',
            sql`"email" IS NOT NULL OR "phone" IS NOT NULL`,
          ),
        ],
      }),
      this.createTable({
        schema: 'platform',
        table: 'CustomerInteraction',
        columns: [
          col('actorId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('channel', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('companyId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('contactId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('followUp', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('stage', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('summary', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'platform',
        table: 'CustomerContact',
        constraint: 'CustomerContact_companyId_id_key',
        columns: ['companyId', 'id'],
      }),
      this.createIndex({
        schema: 'platform',
        table: 'CustomerContact',
        index: 'CustomerContact_companyId_idx_33acc5ed',
        columns: ['companyId'],
      }),
      this.createIndex({
        schema: 'platform',
        table: 'CustomerInteraction',
        index: 'CustomerInteraction_actorId_idx_a58f6b4b',
        columns: ['actorId'],
      }),
      this.createIndex({
        schema: 'platform',
        table: 'CustomerInteraction',
        index: 'CustomerInteraction_companyId_contactId_idx_281699e9',
        columns: ['companyId', 'contactId'],
      }),
      this.createIndex({
        schema: 'platform',
        table: 'CustomerInteraction',
        index: 'CustomerInteraction_companyId_createdAt_idx_5377e5d5',
        columns: ['companyId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'platform',
        table: 'CustomerInteraction',
        index: 'CustomerInteraction_companyId_idx_33acc5ed',
        columns: ['companyId'],
      }),
      this.addForeignKey({
        schema: 'platform',
        table: 'CustomerContact',
        foreignKey: {
          name: 'CustomerContact_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'platform',
        table: 'CustomerInteraction',
        foreignKey: {
          name: 'CustomerInteraction_actorId_fkey',
          columns: ['actorId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'platform',
        table: 'CustomerInteraction',
        foreignKey: {
          name: 'CustomerInteraction_companyId_contactId_fkey',
          columns: ['companyId', 'contactId'],
          references: {
            schema: 'platform',
            table: 'CustomerContact',
            columns: ['companyId', 'id'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'platform',
        table: 'CustomerInteraction',
        foreignKey: {
          name: 'CustomerInteraction_companyId_fkey',
          columns: ['companyId'],
          references: { schema: 'organization', table: 'Company', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
