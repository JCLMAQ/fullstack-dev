import "@dotenvx/dotenvx/config";
import { defineConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";

export default definePrismaConfig({
  orm: defineConfig({
    contract: "libs/prisma/src/lib/prisma/**/*.prisma",
    output: "libs/prisma/src/lib/generated/contract",
    db: {
      connection: process.env["DATABASE_URL"],
    },
  }),
});
