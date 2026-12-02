import { faker } from '@faker-js/faker';
import type { Organization, PrismaClient } from '../../generated/prisma/client';
import { dataOrgEmailUseTo } from './orgEmailUseTo';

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
  prisma: PrismaClient,
) => {
  console.log('Org. Domain: ', i.toString() + '/ Org: ' + iOrg.toString());

  const email = faker.internet.email();
  const description = faker.lorem.paragraph();

  const orgEmail = await prisma.orgEmail.create({
    data: {
      email,
      description,
      org: { connect: { id: org.id } },
    },
  });
  // Email use to
  await prisma.orgEmailUseTo.create({
    data: dataOrgEmailUseTo(orgEmail),
  });

  return orgEmail;
};
