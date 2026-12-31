import type { License, SeatQuota, Structure } from '@db/prisma';

export function activeAt(
  row: { validFrom: Date; validUntil: Date | null },
  now: Date,
) {
  return row.validFrom <= now && (!row.validUntil || row.validUntil > now);
}

export function currentLicense(l: License, now: Date) {
  return !l.revokedAt && (!l.expiresAt || l.expiresAt > now);
}

// Child pools reserve seats inside their closest funded ancestor.
// Unallocated company seats stay available for centrally assigned licences.
export function allocation(
  seats: number,
  structures: Structure[],
  quotas: SeatQuota[],
  licenses: License[],
  now: Date,
) {
  const nodes = new Map(structures.map((s) => [s.id, s]));
  const limits = new Map(quotas.map((q) => [q.structureId, q.seats]));
  const used = new Map<string | null, number>();
  const reserved = new Map<string | null, number>();
  let valid = true;
  for (const l of licenses) {
    if (l.category !== 'PAID' || l.revokedAt) continue;
    used.set(l.structureId, (used.get(l.structureId) ?? 0) + 1);
    if (l.structureId && !limits.get(l.structureId)) valid = false;
  }
  for (const q of quotas) {
    if (!q.seats) continue;
    let parent = nodes.get(q.structureId)?.parentId ?? null;
    const visited = new Set([q.structureId]);
    while (parent) {
      if (visited.has(parent)) {
        valid = false;
        break;
      }
      visited.add(parent);
      if (limits.get(parent)) break;
      parent = nodes.get(parent)?.parentId ?? null;
    }
    reserved.set(parent, (reserved.get(parent) ?? 0) + q.seats);
  }
  function pool(id: string | null) {
    const limit = id === null ? seats : (limits.get(id) ?? 0);
    const assigned = used.get(id) ?? 0;
    const delegated = reserved.get(id) ?? 0;
    const available = limit - assigned - delegated;
    if (available < 0) valid = false;
    return { limit, assigned, delegated, available };
  }
  const central = pool(null);
  const local = structures.map((s) => ({
    id: s.id,
    name: s.name,
    parentId: s.parentId,
    active: s.active && !s.archivedAt && activeAt(s, now),
    ...pool(s.id),
  }));
  return {
    central,
    local,
    valid,
    minimum: central.assigned + central.delegated,
  };
}
