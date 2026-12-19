import type { SeedOrm } from '../seed-orm';
import { faker } from '@faker-js/faker';

export const createProfiles = async (orm: SeedOrm) => {
  const profiles = [];

  // Create 5 profiles that users can connect to
  for (let i = 0; i < 5; i++) {
    const profile = await orm.Profile.create({
      orderProfile: i,
      bio: faker.person.bio(),
      published: true,
      isPublic: true,
    });
    profiles.push(profile);
  }

  console.log(`✓ Created ${profiles.length} profiles`);
  return profiles;
};

export const assignProfilesToUsers = async (
  orm: SeedOrm,
  users: readonly { id: string }[],
  profiles: readonly { id: number }[],
): Promise<void> => {
  for (const user of users) {
    const randomProfile = faker.helpers.arrayElement(profiles);
    await orm.User.where({ id: user.id }).updateFirst({
      Profiles: (relation) => relation.connect({ id: randomProfile.id }),
    });
  }

  console.log(`✓ Assigned profiles to ${users.length} users`);
};
