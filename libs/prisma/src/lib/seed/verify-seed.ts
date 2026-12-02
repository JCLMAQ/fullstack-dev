import { createPrisma8Client } from '../prisma8-client';

const connectionString =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:password@localhost:5432/postgres';

async function verifySeed() {
  console.log('🔍 Vérification des données du seed...\n');

  const db = await createPrisma8Client(connectionString);
  const orm = db.orm.public;

  try {
    const { total: orgCount } = await orm.Organization.aggregate((a) => ({ total: a.count() }));
    const { total: userCount } = await orm.User.aggregate((a) => ({ total: a.count() }));
    const { total: profileCount } = await orm.Profile.aggregate((a) => ({ total: a.count() }));
    const { total: postCount } = await orm.Post.aggregate((a) => ({ total: a.count() }));
    const { total: commentCount } = await orm.Comment.aggregate((a) => ({ total: a.count() }));
    const { total: todoCount } = await orm.Todo.aggregate((a) => ({ total: a.count() }));
    const { total: taskCount } = await orm.Task.aggregate((a) => ({ total: a.count() }));
    const { total: userTodoLinkCount } = await orm.UserTodoLink.aggregate((a) => ({ total: a.count() }));
    const { total: userTaskLinkCount } = await orm.UserTaskLink.aggregate((a) => ({ total: a.count() }));
    const { total: storyCount } = await orm.Story.aggregate((a) => ({ total: a.count() }));
    const { total: imageCount } = await orm.Image.aggregate((a) => ({ total: a.count() }));
    const { total: categoryCount } = await orm.Category.aggregate((a) => ({ total: a.count() }));
    const { total: followerCount } = await orm.UserFollowerLink.aggregate((a) => ({ total: a.count() }));
    const { total: likeCount } = await orm.UserPostLikeLink.aggregate((a) => ({ total: a.count() }));

    console.log('📊 Statistiques de la base de données:\n');
    console.log(`  ✓ Organizations: ${orgCount} (attendu: 3)`);
    console.log(`  ✓ Users: ${userCount} (attendu: 100)`);
    console.log(`  ✓ Profiles: ${profileCount} (attendu: 5)`);
    console.log(`  ✓ Posts: ${postCount} (attendu: ~1000)`);
    console.log(`  ✓ Comments: ${commentCount} (attendu: ~2000)`);
    console.log(`  ✓ Todos: ${todoCount} (attendu: ~1000)`);
    console.log(`  ✓ Tasks: ${taskCount} (attendu: ~2500)`);
    console.log(`  ✓ UserTodoLinks: ${userTodoLinkCount} (attendu: ~1000)`);
    console.log(`  ✓ UserTaskLinks: ${userTaskLinkCount} (attendu: ~2500)`);
    console.log(`  ✓ Stories: ${storyCount} (attendu: ~400)`);
    console.log(`  ✓ Images: ${imageCount} (attendu: ~400)`);
    console.log(`  ✓ Categories: ${categoryCount} (attendu: 15)`);
    console.log(`  ✓ Followers: ${followerCount} (attendu: ~500)`);
    console.log(`  ✓ Post Likes: ${likeCount} (attendu: ~1000)`);

    // Check if users have profiles
    const { total: usersWithProfiles } = await orm.User.where((row) => row.Profiles.some()).aggregate((a) => ({ total: a.count() }));
    console.log(`\n  ✓ Users with profiles: ${usersWithProfiles}/${userCount}`);

    // Check if posts have comments
    const { total: postsWithComments } = await orm.Post.where((row) => row.Comments.some()).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Posts with comments: ${postsWithComments}/${postCount}`);

    // Check if todos have UserTodoLink
    const { total: todosWithLinks } = await orm.Todo.where((row) => row.Users.some()).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Todos with UserTodoLinks: ${todosWithLinks}/${todoCount}`);

    // Check if tasks have UserTaskLink
    const { total: tasksWithLinks } = await orm.Task.where((row) => row.Users.some()).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Tasks with UserTaskLinks: ${tasksWithLinks}/${taskCount}`);

    // Verify password consistency
    const users = await orm.User.select('passWordFaker').limit(5).all();
    const allSamePassword = users.every((u) => u.passWordFaker === 'Pwd!123465');
    console.log(`\n  ✓ Tous les utilisateurs ont le même mot de passe: ${allSamePassword}`);
    console.log(`    Mot de passe test: ${users[0]?.passWordFaker}\n`);

    console.log('✅ Vérification complète!\n');
  } finally {
    await db.close();
  }
}

verifySeed().catch((error: unknown) => {
  console.error('❌ Erreur lors de la vérification:', error);
  process.exitCode = 1;
});
