import type { License, Structure } from '@db/prisma';
import { allocation } from './seat-allocation';
const now = new Date('2026-12-30');
const structures = ['A', 'B', 'C'].map(
  (id, i) =>
    ({
      id,
      parentId: i === 0 ? null : 'A',
      active: true,
      validFrom: now,
      validUntil: null,
    }) as Structure,
);
const quotas = [40, 25, 15].map((seats, i) => ({
  companyId: 'company',
  structureId: structures[i].id,
  seats,
}));
const paid = { structureId: 'B', category: 'PAID', revokedAt: null } as License;
it('réserve 40 places au total pour le siège et ses deux sous-sièges', () => {
  const result = allocation(
    100,
    structures,
    quotas,
    [paid, { ...paid, category: 'GUEST' }, { ...paid, revokedAt: now }],
    now,
  );
  expect(result.valid).toBe(true);
  expect(result.central.available).toBe(60);
  expect(result.local.map((s) => s.available)).toEqual([0, 24, 15]);
  expect(result.minimum).toBe(40);
});
it('refuse la surallocation, la suppression d’un quota occupé et un contrat trop petit', () => {
  expect(allocation(39, structures, quotas, [], now).valid).toBe(false);
  expect(
    allocation(100, structures, quotas, [{ ...paid, structureId: 'A' }], now)
      .valid,
  ).toBe(false);
  expect(
    allocation(100, structures, quotas.slice(0, 1), [paid], now).valid,
  ).toBe(false);
});
