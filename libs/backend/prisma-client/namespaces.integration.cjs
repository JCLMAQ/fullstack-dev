const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const {
  createPrisma8Client,
} = require('../../prisma/src/lib/prisma8-client.ts');
const {
  modelQueries,
  readPage,
  updateInTransaction,
} = require('./src/lib/model-queries.ts');
require('@dotenvx/dotenvx').config({ quiet: true });

test('Prisma CRUD uses the selected namespace and follows cross-schema relations', async () => {
  const url = process.env.DATABASE_URL;
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname),
  );
  const client = await createPrisma8Client(url);
  const rollback = new Error('test rollback');
  try {
    await assert.rejects(
      client.transaction(async (tx) => {
        const code = randomUUID();
        const email = code + '@example.test';
        const { id: userId } = await tx.orm.public.User.create({ email });
        const { id: companyId } = await tx.orm.public.Organization.create({
          name: code,
          emailITAdmin: email,
        });
        await tx.orm.organization.Company.create({
          id: companyId,
          code,
          legalName: code,
        });
        const memberships = modelQueries('iam.Membership', tx);
        const data = {
          companyId,
          userId,
          kind: 'INTERNAL',
          validFrom: '2025-01-01T01:00:00+01:00',
        };
        const { id } = await memberships.create({ data });
        const where = { companyId_userId: { companyId, userId } };
        const select = {
          user: { select: { email: true } },
          company: {
            select: { code: true, organization: { select: { name: true } } },
          },
        };
        assert.deepEqual(await memberships.findUnique({ where, select }), {
          user: { email },
          company: { code, organization: { name: code } },
        });
        const filter = {
          company: { code },
          user: { email },
          validFrom: { lt: '2025-01-02' },
        };
        assert.equal(await memberships.count({ where: filter }), 1);
        const rows = await readPage(
          tx,
          'iam.Membership',
          { where: filter, take: 1 },
          (query) => query.select('id').all(),
        );
        assert.deepEqual(rows, [{ id }]);
        const updated = await updateInTransaction(
          tx,
          'iam.Membership',
          where,
          { status: 'ACTIVE' },
          (query, values) => query.updateFirst(values),
        );
        assert.equal(updated.status, 'ACTIVE');
        assert.equal((await memberships.delete({ where })).id, id);
        assert.equal(await memberships.findUnique({ where }), null);
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await client.close();
  }
});
