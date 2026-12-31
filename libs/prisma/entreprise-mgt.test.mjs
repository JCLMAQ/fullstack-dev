import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const contract = JSON.parse(
  readFileSync(
    new URL('./src/lib/generated/contract/contract.json', import.meta.url),
    'utf8',
  ),
);
const schemas = contract.storage.namespaces;
const tables = (domain) => schemas[domain].entries.table;

test('Les comptes et organisations du contrat commun sont réutilisés', () => {
  assert.equal(tables('iam').User, undefined);
  assert.equal(tables('reference').Language, undefined);
  assert.ok(tables('public').Language);
  const links = [
    ['organization', 'Company', 'id', 'Organization'],
    ['iam', 'Membership', 'userId', 'User'],
    ['iam', 'RoleAssignment', 'grantedById', 'User'],
    ['platform', 'PlatformRoleAssignment', 'userId', 'User'],
    ['platform', 'SupportSession', 'operatorId', 'User'],
    ['audit', 'AuditLog', 'actorId', 'User'],
    ['audit', 'AccessLog', 'actorId', 'User'],
  ];
  for (const [domain, model, field, target] of links) {
    const relation = tables(domain)[model].foreignKeys.find(
      (key) => key.source.columns[0] === field,
    );
    assert.deepEqual(
      relation?.target,
      {
        namespaceId: 'public',
        tableName: target,
        columns: ['id'],
      },
      model + '.' + field,
    );
  }
});

test('Les codes locaux et les règles de hiérarchie sont propres à chaque entreprise', () => {
  for (const table of [
    tables('organization').Structure,
    tables('organization').StructureType,
    tables('iam').Role,
  ]) {
    assert.ok(
      table.uniques.some(({ columns }) => columns.join() === 'companyId,code'),
    );
  }
  const rules = tables('organization').HierarchyRule;
  assert.deepEqual(
    rules.foreignKeys
      .filter((key) => key.target.tableName === 'StructureType')
      .map((key) => key.source.columns.join())
      .sort(),
    ['companyId,childTypeId', 'companyId,parentTypeId'],
  );
});

test('Un rôle plateforme ne nécessite aucune appartenance et ne peut pas être attribué deux fois', () => {
  const table = tables('platform').PlatformRoleAssignment;
  assert.equal(table.columns.companyId, undefined);
  assert.equal(table.columns.grantedById.nullable, true);
  assert.ok(
    table.uniques.some(({ columns }) => columns.join() === 'userId,roleId'),
  );
});

test('Les dix domaines contiennent des tables', () => {
  for (const domain of [
    'organization',
    'location',
    'iam',
    'platform',
    'reference',
    'audit',
    'safety',
    'hr',
    'equipment',
    'billing',
  ]) {
    assert.ok(Object.keys(tables(domain)).length, domain);
  }
});

test('Les références aux données privées conservent l’entreprise', () => {
  for (const domain of Object.keys(schemas)) {
    for (const [name, table] of Object.entries(tables(domain))) {
      for (const { source, target } of table.foreignKeys ?? []) {
        const destination = tables(target.namespaceId)[target.tableName];
        if (!destination.columns.companyId) continue;
        const index = target.columns.indexOf('companyId');
        assert.equal(
          source.columns[index],
          'companyId',
          domain + '.' + name + ' → ' + target.tableName,
        );
      }
    }
  }
});

test('Une dotation vise un travailleur qui peut être sans compte', () => {
  assert.equal(tables('hr').Worker.columns.membershipId.nullable, true);
  assert.ok(
    tables('equipment').Allocation.foreignKeys.some(
      (fk) => fk.target.tableName === 'Worker',
    ),
  );
});

// Les CHECK de cette table utilisent le sous-ensemble SQL commun à SQLite et PostgreSQL.
test('Les contraintes de support refusent une activation incomplète', () => {
  const db = new DatabaseSync(':memory:');
  const checks = tables('platform').SupportSession.checks.map(
    ({ expression }) => 'CHECK (' + expression + ')',
  );
  const valid = {
    scope: 'COMPANY',
    structureId: null,
    mode: 'READ_ONLY',
    state: 'ACTIVE',
    operatorId: 'a',
    approverId: 'b',
    reason: 'Diagnostic',
    ipAddress: '192.0.2.1',
    userAgent: 'test',
    requestedMinutes: 30,
    requestedAt: 1,
    approvedAt: 2,
    mfaVerifiedAt: 3,
    startedAt: 4,
    expiresAt: 34,
    endedAt: null,
  };
  try {
    db.exec(
      'CREATE TABLE session (' +
        [...Object.keys(valid), ...checks].join(',') +
        ')',
    );
    const insert = db.prepare(
      'INSERT INTO session VALUES (' +
        Object.keys(valid)
          .map(() => '?')
          .join(',') +
        ')',
    );
    insert.run(...Object.values(valid));
    for (const change of [
      { approverId: 'a' },
      { approverId: null },
      { reason: ' ' },
      { ipAddress: '' },
      { userAgent: ' ' },
      { mode: 'EMERGENCY' },
      { approvedAt: null },
      { mfaVerifiedAt: null },
      { expiresAt: 4 },
      { structureId: 'Liège' },
      { scope: 'SUBTREE' },
    ]) {
      assert.throws(
        () => insert.run(...Object.values({ ...valid, ...change })),
        /CHECK constraint failed/,
      );
    }
  } finally {
    db.close();
  }
});
