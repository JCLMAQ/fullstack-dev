# prisma

Le schéma PostgreSQL commun se trouve dans `src/lib/prisma/schema.prisma`.

- `pnpm run prisma:generate` est un alias de `pnpm run prisma:contract:emit`.
- `pnpm run prisma:contract:emit` régénère le contrat Prisma 8 et ses types dans `src/lib/generated/contract`, puis les exports de modèles et énumérations pour les DTO partagés. Inclure ces fichiers générés avec chaque changement du schéma.
- `pnpm run prisma:migration:plan` planifie les migrations Prisma 8 à partir du contrat émis.
- `pnpm run prisma-migrate` applique les migrations planifiées dans `migrations/app`.
- `pnpm run prisma:db:verify` vérifie le marqueur Prisma 8 et le schéma PostgreSQL.

Tous les services NestJS et les scripts de seed utilisent le runtime **Prisma 8**.
Les services qui reçoivent des options dynamiques utilisent le convertisseur
partagé dans `libs/backend/prisma-client/src/lib/model-queries.ts`.
Les modèles, énumérations et types de DTO sont dérivés du contrat Prisma 8.
Les types des options HTTP dynamiques sont définis dans `src/lib/contract-types.ts`.
Les validations Zod sont écrites manuellement.
