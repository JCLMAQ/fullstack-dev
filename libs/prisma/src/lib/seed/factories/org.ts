import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization } from '../../generated/prisma/browser';
import { dataOrgDomain } from './orgDomain';
import { dataOrgEmail } from './orgEmail';

// create two Organizations

export const create2Orgs = async (orm: SeedOrm) => {
  const orgs: Pick<Organization, 'id'>[] = [];

  const address1: Record<string, string>[] = [
    { street: faker.location.street() },
    { buildingNumber: faker.location.buildingNumber() },
    { city: faker.location.buildingNumber() },
    { country: faker.location.country() },
    { countryCode: faker.location.countryCode() },
  ];

  const address2: Record<string, string>[] = [
    { street: faker.location.street() },
    { buildingNumber: faker.location.buildingNumber() },
    { city: faker.location.buildingNumber() },
    { country: faker.location.country() },
    { countryCode: faker.location.countryCode() },
  ];

  const org1 = await orm.Organization.create({
    name: 'TheBest',
    emailITAdmin: 'jcl.maquinay@gmail.com',
    description: faker.lorem.paragraph(),
    address: address1,
    webSite: faker.internet.domainName(),
  });
  orgs.push(org1);

  await orm.OrgDomain.create(dataOrgDomain(org1.id, 'thebest', 'be'));
  await orm.OrgEmail.create(dataOrgEmail(org1.id, 'info@thebest.be'));

  console.log('Organization 1: ', org1);

  const org2 = await orm.Organization.create({
    name: 'TheOne',
    emailITAdmin: 'jcl.maquinay@outlook.com',
    description: faker.lorem.paragraph(),
    address: address2,
    webSite: faker.internet.domainName(),
  });
  orgs.push(org2);

  await orm.OrgDomain.create(dataOrgDomain(org2.id, 'theone', 'be'));
  await orm.OrgEmail.create(dataOrgEmail(org2.id, 'info@theone.be'));

  console.log('Organization 2: ', org2);

  return orgs;
};
