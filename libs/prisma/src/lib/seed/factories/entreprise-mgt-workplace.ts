import { randomUUID } from 'node:crypto';
import { faker } from '@faker-js/faker';
import type { SeedNamespaces } from '../seed-orm';

const types = {
  HEAD_OFFICE: 'Siège social',
  BRANCH: 'Siège d’exploitation',
  SUB_BRANCH: 'Sous-siège',
  DIVISION: 'Division',
  DEPARTMENT: 'Département',
  SERVICE: 'Service',
  UNIT: 'Unité',
  TEAM: 'Équipe',
};

export async function createWorkplace(
  orm: SeedNamespaces,
  companyId: string,
  countryId: string,
) {
  const { organization, location, safety, equipment, hr } = orm;
  const typeRows = Object.entries(types).map(([code, name]) => ({
    companyId,
    id: randomUUID(),
    code,
    name,
  }));
  await organization.StructureType.createAndCount(typeRows);
  const typeIds = Object.fromEntries(typeRows.map((t) => [t.code, t.id]));
  const structures: {
    id: string;
    companyId: string;
    code: string;
    name: string;
    typeId: string;
    parentId?: string;
  }[] = [];
  function structure(
    code: string,
    name: string,
    type: keyof typeof types,
    parent?: (typeof structures)[number],
  ) {
    const row = {
      companyId,
      id: randomUUID(),
      code,
      name,
      typeId: typeIds[type],
      parentId: parent?.id,
    };
    structures.push(row);
    return row;
  }
  structure('BRU', 'Bruxelles', 'HEAD_OFFICE');
  const liege = structure('LIE', 'Liège', 'BRANCH');
  const namur = structure('NAM', 'Namur', 'BRANCH');
  const verviers = structure('VER', 'Verviers', 'SUB_BRANCH', liege);
  structure('HUY', 'Huy', 'SUB_BRANCH', liege);
  const production = structure('PROD', 'Production', 'DEPARTMENT', verviers);
  const assembly = structure('ASS', 'Assemblage', 'SERVICE', production);
  const workshop = structure('ATEL', 'Atelier mécanique', 'UNIT', assembly);
  structure('NUIT', 'Équipe de nuit', 'TEAM', workshop);
  await organization.HierarchyRule.createAndCount(
    [
      ['BRANCH', 'SUB_BRANCH'],
      ['SUB_BRANCH', 'DEPARTMENT'],
      ['DEPARTMENT', 'SERVICE'],
      ['SERVICE', 'UNIT'],
      ['UNIT', 'TEAM'],
    ].map(([parent, child]) => ({
      companyId,
      parentTypeId: typeIds[parent],
      childTypeId: typeIds[child],
    })),
  );
  await organization.Structure.createAndCount(structures);

  const site = await location.Site.create({
    companyId,
    countryId,
    name: 'Site industriel de Verviers',
    address: faker.location.streetAddress() + ', 4800 Verviers',
  });
  const building = randomUUID(),
    floor = randomUUID(),
    room = randomUUID(),
    locationId = randomUUID();
  await location.Location.createAndCount([
    {
      companyId,
      siteId: site.id,
      id: building,
      kind: 'BUILDING',
      name: 'Hall A',
    },
    {
      companyId,
      siteId: site.id,
      id: floor,
      kind: 'FLOOR',
      name: 'Rez-de-chaussée',
      parentId: building,
    },
    {
      companyId,
      siteId: site.id,
      id: room,
      kind: 'ROOM',
      name: 'Local machines',
      parentId: floor,
    },
    {
      companyId,
      siteId: site.id,
      id: locationId,
      kind: 'ZONE',
      name: 'Poste de meulage',
      parentId: room,
    },
  ]);
  const area = { companyId, structureId: workshop.id, locationId };
  await location.Occupation.createAndCount([
    area,
    { companyId, structureId: assembly.id, locationId: room },
  ]);
  const hazard = await safety.Hazard.create({
    companyId,
    name: 'Projection de particules métalliques',
  });
  const situation = await safety.WorkSituation.create({
    ...area,
    name: 'Ébavurage de pièces à la meuleuse',
  });
  const risk = await safety.Risk.create({
    ...area,
    hazardId: hazard.id,
    workSituationId: situation.id,
    name: 'Lésion oculaire pendant le meulage',
  });
  // A sibling branch provides a read-only comparison for the external advisor.
  const office = { companyId, structureId: namur.id };
  const stairs = await safety.Hazard.create({
    companyId,
    name: 'Marches glissantes',
  });
  const transit = await safety.WorkSituation.create({
    ...office,
    name: 'Accès aux archives',
  });
  await safety.Risk.create({
    ...office,
    hazardId: stairs.id,
    workSituationId: transit.id,
    name: 'Chute dans les escaliers',
  });
  await equipment.Equipment.create({ ...area, name: 'Meuleuse fixe' });
  const glasses = await equipment.Equipment.create({
    ...area,
    name: 'Lunettes de protection',
  });
  const ppe = await equipment.PPE.create({
    companyId,
    equipmentId: glasses.id,
  });
  const job = await hr.Job.create({
    companyId,
    name: 'Opérateur de production',
  });
  const assignment = { companyId, structureId: workshop.id, jobId: job.id };
  // A temporary worker can receive PPE without being an application user.
  const worker = await hr.Worker.create({
    companyId,
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
  });
  await hr.Assignment.create({ ...assignment, workerId: worker.id });
  await equipment.Allocation.create({
    ...area,
    workerId: worker.id,
    ppeId: ppe.id,
  });
  return {
    liegeId: liege.id,
    namurId: namur.id,
    verviersId: verviers.id,
    assignment,
    riskId: risk.id,
  };
}
