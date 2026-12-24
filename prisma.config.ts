import '@dotenvx/dotenvx/config';
import { defineConfig, postgres18, postgresDriver } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: {
      path: 'libs/prisma/src/lib/prisma/**/*.prisma',
      requiredCapabilities: [...postgres18, ...postgresDriver],
    },
    output: 'libs/prisma/src/lib/generated/contract',
    migrations: { dir: './migrations' },
    db: { connection: process.env['DATABASE_URL'] },
  }),
});
