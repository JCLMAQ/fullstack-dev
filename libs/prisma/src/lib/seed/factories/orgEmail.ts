import { faker } from '@faker-js/faker';

export const dataOrgEmail = (orgId: string, orgEmail: string) => {
  const description = faker.lorem.paragraph();

  return {
    email: orgEmail,
    description,
    orgId,
  };
};
