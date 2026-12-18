import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization } from '../../generated/prisma/browser';
import { dataOrgDomain } from './orgDomain';
import { dataOrgEmail } from './orgEmail';

// Create 3 Organizations

export const create3Orgs = async (orm: SeedOrm) => {
  const orgs: Pick<Organization, 'id' | 'name'>[] = [];

  const orgNames = ['TechCorp', 'InnovateLabs', 'FutureWorks'];
  const domains = ['techcorp', 'innovate', 'future'];
  const emails = [
    'info@techcorp.com',
    'contact@innovate.io',
    'hello@future.dev',
  ];

  for (let i = 0; i < 3; i++) {
    const address: Record<string, string>[] = [
      { street: faker.location.street() },
      { buildingNumber: faker.location.buildingNumber() },
      { city: faker.location.city() },
      { country: faker.location.country() },
      { countryCode: faker.location.countryCode() },
    ];

    const org = await orm.Organization.create({
      name: orgNames[i],
      emailITAdmin: faker.internet.email(),
      description: faker.lorem.paragraph(),
      address: address,
      webSite: faker.internet.domainName(),
    });

    orgs.push(org);

    await orm.OrgDomain.create(dataOrgDomain(org.id, domains[i], 'com'));

    await orm.OrgEmail.create(dataOrgEmail(org.id, emails[i]));

    console.log(`Organization ${i + 1}: ${org.name}`);
  }

  return orgs;
};
