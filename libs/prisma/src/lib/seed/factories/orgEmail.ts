import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Organization } from '../../generated/prisma/browser';

export const dataOrgEmail = (orgId: string, orgEmail: string) => {
  const email = faker.internet.email();
  const description = faker.lorem.paragraph();
  // const orgEmailUseTo =

  return {
    email: orgEmail,
    description,
    orgId,
  };
};

export const createOrgEmail = async (
  i: number,
  iOrg: number,
  org: Organization,
  orm: SeedOrm,
) => {
  console.log('Org. Domain: ', i.toString() + '/ Org: ' + iOrg.toString());

  const email = faker.internet.email();
  const description = faker.lorem.paragraph();

  const orgEmail = await orm.OrgEmail.create({
    email,
    description,
    orgId: org.id,
    OrgEmailUseTos: (rows) => rows.create({
      useTo: faker.lorem.sentence(5),
      isActiv: faker.datatype.boolean(),
    }),
  });

  return orgEmail;
};
