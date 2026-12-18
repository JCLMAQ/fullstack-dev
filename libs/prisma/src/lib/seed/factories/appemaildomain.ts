import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';
import type { Prisma } from '../../generated/prisma/browser';

export const dataAppEmailDomain = (): Prisma.AppEmailDomainCreateInput => ({
  domain: faker.internet.domainName(),
  allowed: faker.datatype.boolean(),
});

export const createAppEmailDomain = async (orm: SeedOrm) => {
  const domain = faker.internet.domainName();
  const allowed = faker.datatype.boolean();
  console.log('AppEmailDomain: ', domain, 'Allowed: ', allowed);
  const appEmailDomain = await orm.AppEmailDomain.create({
    domain,
    allowed,
  });
  return appEmailDomain;
};
