# Fullstack-dev

[Démo client et administration](README-SEEDS.md) · Installation de la base de test, comptes et scénarios de facturation.

## Run tasks

Install dependencies from the workspace root with the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
```

To run the dev server for your app, use:

```sh
pnpm nx serve frontend/app-jcm
```

To create a production bundle:

```sh
pnpm nx build frontend/app-jcm
```

To see all available targets to run for a project, run:

```sh
pnpm nx show project frontend/app-jcm
```

These targets are either [inferred automatically](https://nx.dev/concepts/inferred-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects) or defined in the `project.json` or `package.json` files.

[More about running tasks in the docs &raquo;](https://nx.dev/features/run-tasks?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## Local HTTPS with Portless

Start the API, client and administration together from the workspace root.

```sh
pnpm run start:portless:all
```

Open [the client](https://dev.localhost) or [the administration dashboard](https://admin.dev.localhost). The backend is available at [api.dev.localhost](https://api.dev.localhost). The hostnames use a dot before `localhost`. If Portless reports a custom HTTPS port, include it in the browser URL.

Run `pnpm status:portless:all` to list routes and check all three servers. Use `pnpm stop:portless:all` to stop them.

To run the administration dashboard separately with an existing Portless API, use `pnpm start:admin:portless`, `pnpm status:admin:portless` and `pnpm stop:admin:portless`.

## Local login defaults

The development servers prefill `adminuser@test.be` in the administration app and `user1@test.be` in the client. Set the corresponding test passwords in the Git-ignored `.env.local` at the workspace root, then restart the servers.

```dotenv
DEV_ADMIN_PASSWORD=''
DEV_USER_PASSWORD=''
```

Use dedicated local test credentials only. Each development server includes its password in the JavaScript it serves. Keep those servers on loopback and never publish a `local-login` build. The standard development and production builds use empty fields. No login is submitted automatically.

## Frontend state

The frontend uses NgRx SignalStore from `@ngrx/signals` and imports Toolkit helpers such as `withResource` and `withMutations` from `@ngrx-toolkit/core`. See the [stores README](libs/frontend/stores/README.md).

## Prisma 8 et PostgreSQL

`pnpm run db:docker:up` démarre PostgreSQL 19 (`postgres:19-alpine`) et pgAdmin.
Le volume `basedev-dev-postgres-19-3000` est monté sur `/var/lib/postgresql`.
Au premier démarrage, la base est vide. Les données de PostgreSQL 18 restent
dans `basedev-dev-postgres-3000`. Pour les reprendre, exporter la base depuis
PostgreSQL 18 puis restaurer la sauvegarde dans PostgreSQL 19 avant de lancer
les migrations du projet.

Le serveur charge un [contrat Prisma commun](libs/prisma/README.md) depuis
`libs/prisma/src/lib/prisma/`. Il réunit le schéma `public` et les neuf domaines
[Entreprise-Mgt](libs/prisma/ENTREPRISE-MGT.md).
Les versions de la CLI et de `@prisma/orm-postgres` sont épinglées dans
`package.json`. Elles ont des numéros de préversion distincts.

- `pnpm run prisma:db:verify` compare le contrat à la base configurée dans `.env`.
- `pnpm nx build nest-app --skip-nx-cache` vérifie la compilation du serveur.
- `pnpm nx test prisma-client` vérifie l’adaptateur partagé.

Pour modifier ou supprimer une seule ligne sur une collection
`db.orm.public`, utiliser un filtre unique puis `updateFirst` ou `deleteFirst`.
L’adaptateur `PrismaClientService.query(...)` conserve les méthodes `update`
et `delete` des services existants. Une modification unitaire dans une relation
multiple doit identifier la ligne enfant par une clé unique.

## Prisma Studio intégré

Pour activer Studio, définissez `PRISMA_STUDIO_DATABASE_URL` dans l’environnement de NestJS avec l’URL PostgreSQL de la base à administrer. Les requêtes SQL de Studio utilisent les droits du compte PostgreSQL de cette URL.

Connectez-vous à l’application avec un compte `SUPERADMIN`, puis ouvrez `/prisma-studio`.

[Install Nx Console &raquo;](https://nx.dev/getting-started/editor-setup?utm_source=nx_project&utm_medium=readme&utm_campaign=nx_projects)

## Lectures GraphQL

NestJS publie les lectures sur `POST /api/graphql` avec le préfixe API configuré.
Utiliser le même en-tête `Authorization: Bearer <jeton>` que pour REST.

### Posts

Les requêtes `post` et `posts` sont limitées aux posts non supprimés du propriétaire connecté.
Le détail renvoie `null` pour un identifiant absent ou inaccessible.

```graphql
query MesPosts {
  posts(take: 10, skip: 0) {
    id
    title
    createdAt
  }
}
```

La pagination accepte de 1 à 100 posts par page. Angular utilise Apollo pour le
détail et ses relations. La liste filtrée du SignalStore et les écritures restent
sur REST. Le détail utilise `no-cache` pour éviter de conserver une deuxième
copie des posts dans Apollo.

### Dictionnaires, utilisateurs et organisations

```graphql
query Dictionnaire($afterId: Int! = 0) {
  dictionaryLanguages { id code name }
  dictionaryWords(afterId: $afterId, take: 100) {
    id
    slug
    type
    translations { text language { code } }
  }
}

query MonProfil {
  viewer {
    id
    firstName
    lastName
    nickName
    organizations { id name description }
  }
}
```

Le tableau de gestion charge les mots non supprimés, y compris les brouillons,
avec leurs traductions. L’ordre est celui des identifiants croissants. Pour la
page suivante, passer le dernier identifiant reçu dans `afterId`. La limite
`take` va de 1 à 500, avec 100 par défaut. Les dictionnaires publics de démarrage
et les écritures restent sur REST.

`viewer` utilise le sujet du JWT et renvoie `null` pour un compte absent, supprimé
ou suspendu. Les fiches Post et Todo demandent uniquement l’identifiant du compte
et les identifiants et noms de ses organisations non supprimées. Les opérations
d’administration sur d’autres comptes restent sur REST.

### Génération des types

Après modification d’un resolver ou d’une opération, lancer
`pnpm run graphql:codegen` depuis la racine. Cette commande reconstruit
`schema.graphql` et les documents typés `*.generated.ts` sans serveur ni base
de données. Versionner ces fichiers avec les opérations. Pour étendre le
schéma, ajouter les resolvers dans `scripts/graphql-schema.ts` et les chemins
des documents dans `codegen.ts`.

### Mesures REST et GraphQL

Lancer `pnpm run graphql:benchmark` depuis la racine avec PostgreSQL local
et le fichier `.env` configuré. Le script démarre un serveur de test isolé
et utilise la base en lecture seule. Voir [le protocole et les résultats](docs/benchmark-posts.md).
