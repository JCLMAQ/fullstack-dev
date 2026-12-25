# Entreprise-Mgt

Entreprise-Mgt partage le contrat Prisma 8, la connexion et les migrations du serveur.
Les neuf domaines de la [structure de gestion entreprise](https://chatgpt.com/share/6b2cea60-ede4-83eb-b9c9-b48a48c6adab)
ont chacun un répertoire sous [src/lib/prisma](./src/lib/prisma), à côté du [schéma public](./src/lib/prisma/public).
Chaque fichier d’un domaine Entreprise-Mgt déclare un modèle.
Conserver la directive `// use prisma-8` en première ligne. Les énumérations
se déclarent avant le bloc `namespace`.

Depuis la racine, `pnpm run entreprise-mgt:check` régénère le contrat commun et
lance les tests hors ligne. Dans NestJS, `prismaClientService.db`
donne accès aux collections telles que `db.orm.iam.Membership` et
`db.orm.organization.Company`. L’adaptateur HTTP générique reste limité à
`db.orm.public`.

## Initialisation et rattachement

Une fois la migration appliquée, la commande facultative `pnpm run entreprise-mgt:seed`
ajoute les entrées absentes du catalogue dans la base de `DATABASE_URL`.
Elle crée six rôles de plateforme, neuf modèles de rôles locaux et dix-huit
permissions d’entreprise. Elle ne modifie aucun profil existant et ne crée
aucune attribution ni association entre rôle et permission.

La migration crée les tables vides. Pour activer Entreprise-Mgt pour une organisation,
créer une ligne `organization.Company` avec son identifiant `public.Organization.id`,
un code unique et sa raison sociale (`legalName`). Le nom d’affichage et les
coordonnées restent sur l’organisation. L’entreprise porte aussi le nom commercial,
le numéro BCE (`enterpriseNumber`), la TVA, la forme juridique, le statut et le pays.
Les codes de structure, de type et de rôle sont uniques au sein d’une entreprise.
Les types de structure sont configurables par entreprise, par exemple
`HEAD_OFFICE`, `BRANCH`, `SUB_BRANCH`, `DIVISION`, `DEPARTMENT`, `SERVICE`,
`UNIT` et `TEAM`. Les couples de types parent-enfant autorisés peuvent être
décrits dans `HierarchyRule`. Leur application relève du service de déplacement.

Les appartenances et les rôles sont explicites. Ni `Organization.Members` ni
`User.Roles` ne confèrent de droits Entreprise-Mgt par cette migration. Les relations
aux comptes ciblent `public.User.id`. L’authentification, les états du compte
et la langue restent portés par `User`, `UserSecret` et `Language`.
Pour connaître la dernière connexion, le service devra enregistrer les connexions
réussies dans `audit.AccessLog` puis lire la plus récente pour le compte.
Dans les exports TypeScript, `CompanyRole` désigne `iam.Role`, `Role` conserve
son sens historique et `AccessScope` décrit les périmètres Entreprise-Mgt.

## Relations

- `organization` porte les entreprises et leur arborescence. `location`
  relie les structures aux lieux par les occupations.
- `iam` distingue le compte et ses appartenances. Une entreprise peut créer
  un rôle à partir d’un modèle partagé. Seul le rôle local est attribuable.
- `platform` sépare les droits de plateforme des permissions d’entreprise
  demandées en support. Une ligne de permission représente une demande.
  Le champ `granted` enregistre la décision. L’approbateur est identifié par
  son compte et doit être membre de l’entreprise concernée. Le mode
  `EMERGENCY` figure dans le contrat mais une contrainte interdit son emploi
  en attendant la définition de la procédure renforcée.
- `hr` permet d’affecter un travailleur sans compte. `safety` et `equipment`
  référencent la structure responsable indépendamment du lieu physique.
- `audit` conserve les événements et les accès. `reference` regroupe les
  nomenclatures partagées.

## Autorisations HTTP

Le décorateur `@CompanyAccess()` exporté par `@be/iam` exige une entreprise
et une appartenance actives. Les rôles et permissions proviennent des
affectations valides au moment de la requête. Le serveur lit les paramètres
de route `companyId`, `structureId` et `userId`. Les requêtes métier doivent
filtrer les ressources sur ces mêmes identifiants.

```ts
@CompanyAccess({ permissions: ['risk.read'] })
@Get('companies/:companyId/structures/:structureId/risks')
```

Le contrôle exige toutes les permissions demandées et au moins un des rôles
demandés si la liste des rôles est renseignée. Les droits `SUBTREE` suivent
les ancêtres actifs. Les droits `SELF` nécessitent que `userId` corresponde
au compte authentifié. Les droits globaux restent indépendants.

Pour consulter les droits du compte authentifié, utiliser un JWT d’accès ou
une clé API sur `GET authentication/companies/:companyId/access`. Insérer
`/structures/:structureId`, puis éventuellement `/users/:userId`, avant
`/access` pour préciser la ressource. Le segment utilisateur peut aussi
être utilisé seul. La réponse décrit toujours les droits de l’appelant.

La déconnexion, le changement ou la réinitialisation du mot de passe et
l’activation de la double authentification invalident toutes les sessions
JWT du compte. Les jetons antérieurs à cette migration exigent une reconnexion.

Le test d’intégration utilise PostgreSQL local et annule sa transaction.

```sh
TSX_TSCONFIG_PATH=tsconfig.base.json node --import tsx --test libs/backend/iam/iam.integration.cjs
```

## Limites avant déploiement

Les clés étrangères composites vérifient la cohérence des entreprises.
Elles ne filtrent pas les lectures. Les tests inspectent le contrat émis
et évaluent les contraintes SQL de support sur SQLite en mémoire.
Une intégration PostgreSQL reste nécessaire pour tester les migrations,
les politiques RLS et les privilèges du journal en écriture seule.

L’API devra notamment contrôler les cycles indirects, les délégations,
le dernier Super-Admin actif, les transitions de session et les droits
effectifs à chaque opération. Les champs d’approbation et de vérification
MFA doivent être renseignés par le serveur après contrôle.
