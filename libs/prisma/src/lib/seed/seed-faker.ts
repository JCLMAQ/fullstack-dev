import { createPrisma8Client } from '../prisma8-client';
import type { SeedNamespaces } from './seed-orm';
import { seedEntrepriseMgtDemo } from './factories/entreprise-mgt-demo';
import { createAppEmailDomain } from './factories/appemaildomain';
import { createCategories } from './factories/category';
import { createGroup } from './factories/group';
import { dataImage } from './factories/image';
import { create2Orgs } from './factories/org';
import { createPost } from './factories/post';
import { dataPostLike } from './factories/postLike';
import { createStory } from './factories/story';
import { createTask } from './factories/task';
import { createTodo } from './factories/todo';
import { create4Users } from './factories/user';
import { dataUserFollower } from './factories/userFollower';

const connectionString =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:password@localhost:5432/postgres';

async function seed(namespaces: SeedNamespaces) {
  const orm = namespaces.public;
  // App Email Domain Allowed
  await createAppEmailDomain(orm);

  // Create two Organization
  const orgs = await create2Orgs(orm);

  // Create 4 users
  const users = await create4Users(orm, orgs);

  // The third generated account advises every demo company.
  await seedEntrepriseMgtDemo(namespaces, orgs, users[2].id);

  // Create Categories for Post
  await createCategories(10, orm);
  const categories = await orm.Category.all();

  // Create posts, groups and tasks linked to user and Organization
  let iOrg = 0;
  let iUser = 0;
  for (const org of orgs) {
    // 2 Organizations
    iOrg = iOrg + 1;
    const usersFound = await orm.User.where((user) =>
      user.Orgs.some((memberOrg) => memberOrg.id.eq(org.id)),
    ).all();
    for (const user of usersFound) {
      // 4 users
      iUser = iUser + 1;
      // each user has 2 posts
      for (let z = 0; z < 2; z++) {
        // Create Post and assign one Category
        await createPost(iOrg, iUser, z, org, user, categories[iUser], orm);
      }

      // each user has 2 todo
      for (let x = 0; x < 2; x++) {
        const todo = await createTodo(iOrg, iUser, x, org, user, orm);
        // each todo has two task:
        for (let m = 0; m < 2; m++) {
          await createTask(iOrg, iUser, m, org, user, x, todo, orm);
        }
      }

      // each user has 2 stories
      for (let j = 0; j < 2; j++) {
        const story = await createStory(iOrg, iUser, j, user, orm);

        // each story has 1 image
        await orm.Image.create(dataImage(story.id, 'story', j));
      }

      // create 2 groups per user
      for (let k = 0; k < 2; k++) {
        await createGroup(k, iOrg, iUser, org, user, orm);
      }
    }
  }
  // let's make first 2 users follow each other
  await orm.UserFollowerLink.create(dataUserFollower(users[0], users[1]));
  await orm.UserFollowerLink.create(dataUserFollower(users[1], users[0]));

  const posts = await orm.Post.orderBy((post) => post.numSeq.asc())
    .limit(3)
    .all();

  // The second user likes the first three posts.
  for (const post of posts) {
    await orm.UserPostLikeLink.create(dataPostLike(users[1], post));
  }
}

async function main() {
  const db = await createPrisma8Client(connectionString);
  try {
    await db.transaction(async (tx) => seed(tx.orm));
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exitCode = 1;
});
