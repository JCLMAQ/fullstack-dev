# prisma

Le schéma PostgreSQL commun se trouve dans `src/lib/prisma/schema.prisma`.

- `pnpm run prisma:generate` génère le client Prisma 7 et les schémas Zod.
- `pnpm run prisma:contract:emit` régénère le contrat Prisma 8 et ses types dans `src/lib/generated/contract`. Inclure ces fichiers générés avec chaque changement du schéma.
- `pnpm run prisma:migration:plan` planifie les migrations Prisma 8 à partir du contrat émis.
- `pnpm run prisma-migrate` applique les migrations planifiées dans `migrations/app`.
- `pnpm run prisma:db:verify` vérifie le marqueur Prisma 8 et le schéma PostgreSQL.

Les scripts de seed et les services IAM, fichiers, images, domaines e-mail
applicatifs et paramètres de configuration utilisent Prisma 8 à l’exécution.
Plusieurs services d’accès aux données appellent encore le client Prisma 7,
notamment pour les mutations imbriquées et les requêtes à options dynamiques.
