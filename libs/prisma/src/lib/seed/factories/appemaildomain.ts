import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';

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
