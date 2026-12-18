import { faker } from "@faker-js/faker";
import type { OrgEmail, Prisma } from '../../generated/prisma/browser';

export const dataOrgEmailUseTo = (emailOrg: OrgEmail): Prisma.OrgEmailUseToCreateInput => {
  const useTo = faker.lorem.sentence(5);
  const isActiv = faker.datatype.boolean();

  return { useTo, isActiv, emailOrg: { connect: { id: emailOrg.id }} };

};
