import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization } from '../../generated/prisma/browser';

export const dataOrgDomain = (
  orgId: string,
  domainName: string,
  extension: string,
) => {
  // const domainName = faker.internet.domainWord();
  // const extension = faker.internet.domainSuffix();

  return {
    domainName,
    extension,
    orgId,
  };
};

export const createOrgDomain = async (
  i: number,
  iOrg: number,
  org: Organization,
  orm: SeedOrm,
) => {
  console.log('Org. Domain: ', i.toString() + '/ Org: ' + iOrg.toString());
  const domainName = faker.internet.domainWord();
  const extension = faker.internet.domainSuffix();

  const orgDomain = await orm.OrgDomain.create({
    domainName,
    extension,
    orgId: org.id,
  });
  return orgDomain;
};
