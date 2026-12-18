# prisma

Le schéma PostgreSQL commun se trouve dans `src/lib/prisma/schema.prisma`.

- `pnpm run prisma:generate` régénère les types de DTO historiques et les schémas Zod utilisés par Angular et NestJS. Cette étape utilise encore le générateur Prisma 7, indépendamment du runtime.
- `pnpm run prisma:contract:emit` régénère le contrat Prisma 8 et ses types dans `src/lib/generated/contract`. Inclure ces fichiers générés avec chaque changement du schéma.
- `pnpm run prisma:migration:plan` planifie les migrations Prisma 8 à partir du contrat émis.
- `pnpm run prisma-migrate` applique les migrations planifiées dans `migrations/app`.
- `pnpm run prisma:db:verify` vérifie le marqueur Prisma 8 et le schéma PostgreSQL.

Tous les services NestJS et les scripts de seed utilisent le runtime **Prisma 8**.
Les services qui reçoivent des options dynamiques utilisent le convertisseur
partagé dans `libs/backend/prisma-client/src/lib/model-queries.ts`.
Les types de DTO et les schémas Zod générés existants restent utilisés par les API
et le frontend. Leur génération est une étape explicite, distincte du démarrage
et des migrations de la base.
