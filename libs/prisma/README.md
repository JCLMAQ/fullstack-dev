# prisma

La [configuration racine](../../prisma.config.ts) charge tous les fichiers `src/lib/prisma/**/*.prisma`
dans un seul contrat Prisma 8 et déclare les capacités communes via
`postgres18` et `postgresDriver`. Les neuf domaines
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

- `pnpm run db:start` initialise et vérifie la [base de démonstration complète](../../README-SEEDS.md#2-charger-la-base-et-démarrer) en local.
- `pnpm run db:emit` régénère le contrat, ses types et les exports partagés des modèles et énumérations.
- `pnpm run db:init --dry-run` prévisualise l’initialisation à partir du contrat émis. Sur une base neuve indépendante, `pnpm run db:init` crée les objets et signe le schéma.
- `pnpm run db:plan --name ma_modification` prépare une migration à partir du contrat émis.
- `pnpm run db:status` affiche les migrations appliquées et celles qui restent à exécuter.
- Après revue, `pnpm run db:migrate` applique les migrations et met à jour `migrations/app/refs/db.json` avec `--advance-ref db`.
- `pnpm run db:verify` vérifie la signature et le schéma PostgreSQL.
- `pnpm run db:studio` ouvre Prisma Studio.

Pour reproduire la base du projet avec son historique, lancer `pnpm run start:prisma`
sur une base vide, puis `pnpm run db:verify`. Ce parcours enchaîne l’émission
du contrat et l’application des migrations existantes. Il ne nécessite aucun
appel préalable à `db:init`.

Les anciennes commandes `prisma:generate`, `prisma:contract:emit`, `prisma:migration:plan`,
`prisma-migrate`, `prisma:db:verify` et `prisma:studio` restent disponibles.

Le [guide des données de démonstration](src/lib/seed/README.md) détaille
l’ordre des commandes, les deux scénarios Faker et les vérifications à effectuer.

Tous les services NestJS et les scripts de seed utilisent le runtime **Prisma 8**.
Dans NestJS, `PrismaClientModule` exige `DATABASE_URL`, crée le client une seule fois
et le fournit via `PrismaClientService.db`. Le service ouvre la connexion au démarrage
et la ferme à la destruction du module. Pour les nouvelles requêtes typées, utiliser
par exemple `this.prisma.db.orm.public.User.where({ id }).first()`.

Pour une liste dont les relations sont fixes, `readPage` de `@db/prisma-client`
applique les filtres, le tri et la pagination avant la sélection des relations.
Un curseur absent de la base renvoie une liste vide. Une valeur négative de
`take` permet de parcourir les résultats en sens inverse.

```ts
return readPage(this.prisma.db, 'Word', { where, orderBy, skip, take }, (query) =>
  query.include('translations', (rows) => rows.include('language')).all(),
);
```

Pour les projections dynamiques, appliquer les filtres d’accès sur la collection
avant de passer la requête à `projectFields`. Cette fonction traduit les champs
GraphQL autorisés ou les relations HTTP demandées et restitue les compteurs
sous `_count`.

```ts
const posts = this.prisma.db.orm.public.Post.where({ ownerId, isDeleted: 0 });
return projectFields('Post', posts, { select }).all();
```

Pour modifier une ligne à partir d’un DTO, `updateRow` valide la clé unique et
verrouille la ligne avant de calculer les opérations arithmétiques et les
remplacements de relations. Dans une transaction ouverte par `db.transaction`,
utiliser `updateInTransaction(tx, …)`. Les mutations en lot passent par
`bulkData` et `updateAndCount`.

La factory `createPrisma8Client` importe le runtime PostgreSQL et le contrat
statiquement. Le module prépare le contrat une fois et chaque appel renvoie
une promesse de client indépendant. Dans les scripts, fermer le client avec
`await db.close()` dans un bloc `finally`.

Le service NestJS expose `db` et gère le cycle de vie du client. Les anciennes
méthodes `query()` et `transaction()` du service ont été retirées. Seul le
middleware CRUD choisit le modèle à l’exécution avec `modelQueries`.

Les modèles, énumérations et types de DTO sont dérivés du contrat Prisma 8.
Les types des options HTTP dynamiques sont définis dans `src/lib/contract-types.ts`.
Les validations Zod sont écrites manuellement.

## Requêtes dans plusieurs schémas

Dans les services métier, utiliser directement la collection typée et choisir
les colonnes nécessaires. Pour une requête d’entreprise, prendre le périmètre
autorisé côté serveur et l’appliquer dans la requête.

```ts
return db.orm.iam.Membership
  .where({ companyId, userId, status: 'ACTIVE' })
  .select('id', 'validFrom')
  .include('company', company => company.select('code'))
  .first();
```

Les fonctions de conversion des DTO conservent le nom court pour `public`
(par exemple `User`). Les autres modèles utilisent `namespace.Modèle`,
comme `iam.Membership` ou `organization.Company`. Les relations suivent
le schéma cible déclaré dans le contrat. Les clés des modèles sont des
constantes du serveur. Elles ne donnent aucune autorisation HTTP.

```ts
const where: WhereUniqueDto<'iam.Membership'> = {
  companyId_userId: { companyId, userId },
};
return db.orm.iam.Membership
  .where(uniqueWhere('iam.Membership', where))
  .select('id', 'status')
  .first();
```

Test sur PostgreSQL local avec annulation de la transaction

```sh
TSX_TSCONFIG_PATH=tsconfig.base.json node --import tsx --test libs/backend/prisma-client/namespaces.integration.cjs
```

## Compatibilité des données

Le découpage conserve les champs et relations des services actuels. Avant de
remplacer `isDeleted` et `isDeletedDT` par `deletedAt`, vérifier les incohérences
entre indicateur et date et adapter les filtres de suppression et de restauration.
Pour remplacer `associatedId` et `associationType` par des relations explicites,
recenser les cibles orphelines et reprendre les associations utilisateur des
images. Vérifier également les usages des champs historiques `File.name`,
`type`, `data` et `size` avant toute suppression.
