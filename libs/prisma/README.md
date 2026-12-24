# prisma

La configuration racine charge tous les fichiers `src/lib/prisma/**/*.prisma`
dans un seul contrat Prisma 8. [schema.prisma](src/lib/prisma/schema.prisma)
déclare les capacités PostgreSQL communes. Les neuf domaines
[Entreprise-Mgt](./ENTREPRISE-MGT.md) ont chacun leur propre répertoire.

Les modèles du schéma PostgreSQL `public` sont regroupés par domaine dans
[public/](src/lib/prisma/public). Chaque fichier déclare le même espace de noms
`namespace public`, accessible depuis `db.orm.public`.

| Fichier | Contenu |
|---|---|
| [identity.prisma](src/lib/prisma/public/identity.prisma) | Comptes, profils, coordonnées et authentification |
| [organizations.prisma](src/lib/prisma/public/organizations.prisma) | Organisations, groupes, configuration et suivi des modifications |
| [content.prisma](src/lib/prisma/public/content.prisma) | Publications, catégories, commentaires et relations sociales |
| [dictionary.prisma](src/lib/prisma/public/dictionary.prisma) | Langues, traductions et étiquettes |
| [media.prisma](src/lib/prisma/public/media.prisma) | Fichiers, images et associations |
| [work.prisma](src/lib/prisma/public/work.prisma) | Tâches, listes à faire, états et affectations |

## Commandes

- `pnpm run prisma:generate` est un alias de `pnpm run prisma:contract:emit`.
- `pnpm run prisma:contract:emit` régénère le contrat Prisma 8 et ses types dans `src/lib/generated/contract`, puis les exports de modèles et énumérations pour les DTO partagés. Inclure ces fichiers générés avec chaque changement du schéma.
- `pnpm run prisma:migration:plan` planifie les migrations Prisma 8 à partir du contrat émis.
- `pnpm run prisma-migrate` applique les migrations planifiées dans `migrations/app`.
- `pnpm run prisma:db:verify` vérifie le marqueur Prisma 8 et le schéma PostgreSQL.

Le [guide des données de démonstration](src/lib/seed/README.md) détaille
l’ordre des commandes, les deux scénarios Faker et les vérifications à effectuer.

Tous les services NestJS et les scripts de seed utilisent le runtime **Prisma 8**.
Les services qui reçoivent des options dynamiques utilisent le convertisseur
partagé dans `libs/backend/prisma-client/src/lib/model-queries.ts`.
Les modèles, énumérations et types de DTO sont dérivés du contrat Prisma 8.
Les types des options HTTP dynamiques sont définis dans `src/lib/contract-types.ts`.
Les validations Zod sont écrites manuellement.

## Compatibilité des données

Le découpage conserve les champs et relations des services actuels. Avant de
remplacer `isDeleted` et `isDeletedDT` par `deletedAt`, vérifier les incohérences
entre indicateur et date et adapter les filtres de suppression et de restauration.
Pour remplacer `associatedId` et `associationType` par des relations explicites,
recenser les cibles orphelines et reprendre les associations utilisateur des
images. Vérifier également les usages des champs historiques `File.name`,
`type`, `data` et `size` avant toute suppression.
