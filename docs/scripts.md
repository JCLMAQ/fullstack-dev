# Scripts du package.json racine

Exécutez les commandes depuis la racine du dépôt avec pnpm. Les scripts qui utilisent `dotenvx` chargent les variables d’environnement du projet. Les définitions se trouvent dans [package.json](../package.json).

Pour une démonstration locale, vérifiez que `DATABASE_URL` pointe vers une base PostgreSQL isolée, puis lancez `pnpm run db:start`. Une fois la préparation terminée, lancez `pnpm run start:dev:full`. Les commandes de démarrage des applications supposent que la base est prête.

## Démarrage avec Nx

Les deux premières commandes exécutent successivement `configangular` en mode `dev`, `configproxy` et `update-project-port`. Si une étape échoue, la suite ne démarre pas.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run start:dev:full` | Lance en parallèle l’API NestJS, le client Angular et l’administration. |
| `pnpm run "dev:start Api and Web"` | Lance uniquement l’API et le client. Les guillemets préservent les espaces du nom. |
| `pnpm run start:backend:dev` | Régénère le proxy puis démarre `nest-app` avec surveillance des fichiers. |
| `pnpm run start:frontend:dev` | Génère les environnements Angular et le proxy puis lance `frontend/app-jcm` avec surveillance des fichiers. |
| `pnpm run start:admin:dev` | Démarre directement `frontend/app-admin` avec sa configuration Nx existante. |

## Accès local avec Portless

Le [script Bash](../scripts/portless.sh) démarre le proxy Portless et configure les routes locales. Les commandes `status` affichent les routes et testent les URL avec curl. Elles acceptent les réponses HTTP 2xx et 3xx, ainsi que 401 pour l’API. Les arrêts ciblent les services lancés via Portless et laissent les serveurs Nx lancés directement en place.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run portless:start:backend` | Démarre l’API (`api.dev`, port 3000). |
| `pnpm run portless:stop:backend` | Arrête l’API (`api.dev`, port 3000). |
| `pnpm run portless:status:backend` | Vérifie l’API (`api.dev`, port 3000). |
| `pnpm run portless:start:admin` | Démarre l’administration (`admin.dev`, port 4001). |
| `pnpm run portless:stop:admin` | Arrête l’administration (`admin.dev`, port 4001). |
| `pnpm run portless:status:admin` | Vérifie l’administration (`admin.dev`, port 4001). |
| `pnpm run portless:start:frontend` | Démarre le client (`dev`, port 4000). |
| `pnpm run portless:stop:frontend` | Arrête le client (`dev`, port 4000). |
| `pnpm run portless:status:frontend` | Vérifie le client (`dev`, port 4000). |
| `pnpm run portless:start:all` | Démarre les trois services. |
| `pnpm run portless:stop:all` | Arrête les trois services. |
| `pnpm run portless:status:all` | Vérifie les trois services. |
| `pnpm run portless:clean` | Supprime les routes Portless obsolètes avec `portless prune`. |

## Dépendances et migrations Nx

Pour mettre Nx à jour, examinez les modifications de `nxupdate`, installez les dépendances mises à jour puis lancez `nxmigrate`.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run pnpm-install` | Installe les dépendances et autorise la modification de `pnpm-lock.yaml`. |
| `pnpm run pnpm-auto-update` | Met à jour les dépendances dans les plages de versions déclarées. |
| `pnpm run pnpm-approve-builds-scripts` | Ouvre la sélection interactive des dépendances autorisées à exécuter leurs scripts de compilation. |
| `pnpm run nxupdate` | Demande à Nx de préparer la migration vers la dernière version, avec mise à jour des dépendances et, si nécessaire, création de `migrations.json`. |
| `pnpm run nxmigrate` | Exécute les migrations Nx préparées. Elles peuvent modifier le code et la configuration. |

## PostgreSQL et Prisma

Vérifiez `DATABASE_URL` avant toute migration. La restriction aux bases locales de démonstration est implémentée dans [db-start.mjs](../scripts/db-start.mjs). Les commandes individuelles ne passent pas par ce contrôle.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run db:start` | Se connecte à PostgreSQL et lance Docker si la connexion est refusée. Exécute `start:prisma`, vérifie la base, prépare les données puis lance `seed-verify`. |
| `pnpm run db:docker:up` | Construit si nécessaire et démarre PostgreSQL en arrière-plan avec [Docker Compose](../docker/docker-compose.yml). |
| `pnpm run db:docker:down` | Arrête et supprime les conteneurs Compose en conservant le volume nommé `postgres-data`. |
| `pnpm run start:prisma` | Enchaîne `db:emit` et `db:migrate`. Cette commande modifie la base. |
| `pnpm run db:emit` | Génère le contrat Prisma puis les exports TypeScript `contract-models.ts` et `contract-enums.ts`. |
| `pnpm run db:init` | Initialise la base cible avec `prisma db init`. |
| `pnpm run db:plan` | Prépare le plan de migration Prisma pour examiner les changements avant application. |
| `pnpm run db:status` | Affiche l’état des migrations Prisma. |
| `pnpm run db:migrate` | Applique les migrations et avance la référence `db` avec `--advance-ref db`. |
| `pnpm run db:verify` | Contrôle la conformité de la base au contrat Prisma. |
| `pnpm run db:studio` | Ouvre Prisma Studio pour consulter et modifier les données. |
| `pnpm run prisma:generate` | Alias de `db:emit` avec les mêmes effets. |
| `pnpm run prisma:contract:emit` | Alias de `db:emit` avec les mêmes effets. |
| `pnpm run prisma:migration:plan` | Alias de `db:plan` avec les mêmes effets. |
| `pnpm run prisma-migrate` | Alias de `db:migrate` avec les mêmes effets. |
| `pnpm run prisma:db:verify` | Alias de `db:verify` avec les mêmes effets. |
| `pnpm run prisma:studio` | Alias de `db:studio` avec les mêmes effets. |

`db:start` initialise les paramètres et les langues si les deux tables sont vides. Si une seule est vide, il s’arrête. Il charge ensuite les dictionnaires et ne lance `seed-complete` que si aucun utilisateur ni aucune organisation n’existe.

## Données de démonstration et contrôles

**Réservez les jeux de données au développement et aux tests.** Les mots de passe de démonstration sont publics. Désactivez les envois de courriels et consultez le [guide des scénarios](../README-SEEDS.md). Les commandes de chargement passent par `seed:run`.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run seed:run` | Exécute `db:verify` puis lance avec `tsx` le fichier TypeScript fourni en argument. |
| `pnpm run seed-param` | Charge les paramètres initiaux et les langues. |
| `pnpm run seed-dictionaries` | Alimente les dictionnaires de référence. |
| `pnpm run seed-faker` | Crée le scénario rapide avec 2 entreprises et 4 comptes clients. |
| `pnpm run seed-complete` | Crée le scénario complet avec 3 entreprises, 100 comptes clients et un abonnement à l’essai. |
| `pnpm run seed-branding` | Ajoute les identités visuelles manquantes en préservant les choix existants. |
| `pnpm run seed-verify` | Vérifie les données de démonstration avec `verify-seed.ts`. |
| `pnpm run entreprise-mgt:seed` | Charge le catalogue de gestion d’entreprise dans une transaction. |
| `pnpm run entreprise-mgt:check` | Régénère le contrat Prisma puis exécute les tests Node de `entreprise-mgt.test.mjs`. |
| `pnpm run preprod:check` | Vérifie la configuration et les fichiers de préproduction sans contacter les services. Renvoie un code d’échec en cas d’anomalie. |

## GraphQL et images

Relancez la génération après une modification du schéma de l’API.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run graphql:codegen` | Exporte `schema.graphql` puis génère les fichiers `.generated.ts` selon [codegen.ts](../codegen.ts). |
| `pnpm run graphql:codegen:watch` | Relance la commande précédente avec `--watch` pour surveiller les entrées de GraphQL Code Generator. L’export du schéma a lieu au démarrage. |
| `pnpm run graphql:benchmark` | Compare les performances REST et GraphQL sur les publications. Voir le [protocole de mesure](benchmark-posts.md). |
| `pnpm run sync-images` | Parcourt `uploads/images` et crée les enregistrements manquants en base en les associant au premier utilisateur. |

## Configuration locale et ports

Ces commandes peuvent écraser des fichiers de configuration ou interrompre des services en cours.

| Commande | Objet et effets |
| --- | --- |
| `pnpm run configangular` | Réécrit `environment.ts` et `environment.prod.ts` dans `libs/frontend/core/bootstrap/src/environments/`. |
| `pnpm run configproxy` | Régénère `proxy.config.json` à la racine pour rediriger les requêtes vers le backend. |
| `pnpm run update-project-port` | Inscrit `API_FRONTEND_PORT` (4200 par défaut) dans les cibles `serve` et, si présente, `serve-static` de `apps/frontend/app-jcm/project.json`. |
| `pnpm run cleanup-ports` | **Arrêt forcé** des processus sur les ports 3000, 4000, 5432 et 5555, y compris PostgreSQL. Avec `--all` ou `-a`, cible tous les processus Node accessibles, même hors du dépôt. |
