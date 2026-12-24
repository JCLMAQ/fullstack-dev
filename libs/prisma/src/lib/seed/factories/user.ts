import type { SeedOrm } from '../seed-orm';

import { faker } from '@faker-js/faker';
import { hash } from 'bcrypt';

// create the 4 user: 3 attached to the Org1 and one to the Org2

export const create4Users = async (
  orm: SeedOrm,
  orgs: readonly { id: string }[],
) => {
  const users = [];

  const passWordFaker = 'Azerty123456789##';

  // Hash the password once with bcrypt (same as authentication service)
  const pwdHash = await hash(passWordFaker, 10);

  const user1 = await orm.User.create({
    email: 'alice@prisma.io',
    firstName: 'alice',
    lastName: 'Merveille',
    nickName: 'ALMER',
    dateOfBirth: faker.date.birthdate(),
    passWordFaker: passWordFaker,
    Orgs: (relation) => relation.connect({ id: orgs[0].id }),
    isValidated: new Date(),
    Roles: ['USER'],
    userSecret: (secret) =>
      secret.create({
        pwdHash: pwdHash,
        isAdmin: false,
      }),
  });
  users.push(user1);
  console.log('User 1:', user1.email);

  const user2 = await orm.User.create({
    firstName: 'bob',
    lastName: 'Morane',
    email: 'bob@prisma.io',
    nickName: 'MOBOB',
    passWordFaker: passWordFaker,
    dateOfBirth: faker.date.birthdate(),
    Orgs: (relation) => relation.connect({ id: orgs[0].id }),
    isValidated: new Date(),
    Roles: ['USER'],
    userSecret: (secret) =>
      secret.create({
        pwdHash: pwdHash,
        isAdmin: false,
      }),
  });
  users.push(user2);
  console.log('User 2:', user2.email);

  const user3 = await orm.User.create({
    firstName: 'Toi',
    lastName: 'TOIT',
    email: 'toi@toit.be',
    nickName: 'TOITOI',
    passWordFaker: passWordFaker,
    dateOfBirth: faker.date.birthdate(),
    Orgs: (relation) => relation.connect({ id: orgs[0].id }),
    isValidated: new Date(),
    Roles: ['USER'],
    userSecret: (secret) =>
      secret.create({
        pwdHash: pwdHash,
        isAdmin: false,
      }),
  });
  users.push(user3);
  console.log('User 3:', user3.email);

  const user4 = await orm.User.create({
    firstName: 'Moi',
    lastName: 'MAQ',
    email: 'jcm@jcm.be',
    nickName: 'JCM',
    passWordFaker: passWordFaker,
    dateOfBirth: faker.date.birthdate(),
    Orgs: (relation) => relation.connect({ id: orgs[1].id }),
    isValidated: new Date(),
    Roles: ['ADMIN'],
    userSecret: (secret) =>
      secret.create({
        pwdHash: pwdHash,
        isAdmin: true,
      }),
  });
  users.push(user4);
  console.log('User 4:', user4.email);

  return users;
};
