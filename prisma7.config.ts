import "@dotenvx/dotenvx/config";
import { defineConfig, env } from "@prisma/prisma7/config";

// Ce CLI est utilisé uniquement pour les DTO et schémas Zod historiques.
export default defineConfig({
  schema: "libs/prisma/src/lib/prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
