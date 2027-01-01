# Base de démonstration client et administration

Les deux applications partagent la même base PostgreSQL. Ouvrez le [client](http://localhost:4000) et l’[administration](http://localhost:4001) dans deux onglets pour suivre une même facture côté entreprise et côté plateforme.

> **Réservé au développement et aux tests.** Vérifiez que `DATABASE_URL` désigne une base vide et isolée. Les mots de passe de démonstration sont publics et ceux des clients sont aussi conservés en clair dans `passWordFaker`. Désactivez les envois de courriels.

## 1. Choisir un scénario

| Données | Rapide · `seed-faker` | Complet · `seed-complete` |
|---|---:|---:|
| Entreprises | 2 | 3 |
| Logos et thèmes clair/sombre | 2 | 3 |
| Comptes clients | 4 | 100 |
| Comptes de plateforme | 2 | 2 |
| Licences attribuées | 5 | 102 |
| Abonnements actifs | 2 | 2 |
| Abonnements à l’essai | 0 | 1 |
| Interactions CRM | 4 | 6 |
| Factures | 2 | 2 |
| Paiements simulés | 2 | 2 |

Sur une base de démonstration déjà peuplée, après migration, exécutez
`pnpm run seed-branding` pour ajouter les identités visuelles manquantes.
La commande conserve les réglages existants, y compris les suppressions volontaires.
Les deux scénarios créent automatiquement les logos WebP et les palettes claires
et sombres. Dans le client, ouvrez le menu de l’entreprise puis **Identité visuelle**
avec un compte administrateur de cette entreprise.

Le scénario rapide suffit pour comparer une facture réglée et un paiement refusé. Choisissez le scénario complet pour tester aussi l’essai gratuit et les listes volumineuses. Le conseiller externe a une licence par entreprise, ce qui explique le nombre de licences supérieur au nombre de comptes clients.

## 2. Charger la base et démarrer

Depuis la racine du dépôt, installez les dépendances avec `pnpm install --frozen-lockfile`.

Pour initialiser le scénario complet en local, lancez `pnpm run db:start`.
Si PostgreSQL refuse la connexion, la commande démarre le service Docker Compose
du dépôt et attend qu’il soit prêt. Elle génère le contrat Prisma, applique les
migrations, initialise les paramètres et les langues, ajoute les mots manquants
du dictionnaire, charge le scénario complet puis vérifie les données.

Une relance conserve les paramètres et ignore `seed-complete` dès qu’il existe
un utilisateur ou une organisation. Elle ne convertit donc pas le scénario rapide
en scénario complet. Lancez ensuite `pnpm run start:dev` pour les applications.

### Exécution manuelle

Avec Docker, lancez `pnpm run db:docker:up` et attendez que PostgreSQL soit prêt.

Exécutez **un seul scénario par base**. Pour le scénario rapide, remplacez `seed-complete` par `seed-faker` dans le bloc suivant. La ligne `seed-dictionaries` est facultative.

```sh
pnpm run start:prisma
pnpm run seed-param
pnpm run seed-dictionaries
pnpm run seed-complete
pnpm run seed-verify
pnpm run start:dev
```

Lancez la vérification avant de consulter les notifications ou de modifier les contrats. Elle contrôle notamment les identifiants, les permissions, les licences, les montants des factures et les résultats des paiements. La dernière commande démarre l’API et les deux applications.

## 3. Se connecter

Pour les deux scénarios, ouvrez [l’administration](http://localhost:4001) avec `admin@example.test` et le mot de passe `DemoAdmin!2026`. Ce compte gère le CRM, les tarifs, les abonnements, les factures, les paiements et les paramètres. Le second compte de plateforme sert à l’historique du support et ne possède aucun mot de passe local.

Dans [l’espace client](http://localhost:4000), choisissez le compte qui correspond au scénario chargé.

| Scénario | Entreprise ou rôle | Courriel | Mot de passe |
|---|---|---|---|
| Complet | TechCorp | `demo-1@example.test` | `Pwd!123456` |
| Complet | InnovateLabs | `demo-2@example.test` | `Pwd!123456` |
| Complet | FutureWorks | `demo-6@example.test` | `Pwd!123456` |
| Complet | Conseiller externe | `demo-3@example.test` | `Pwd!123456` |
| Rapide | TheBest | `alice@prisma.io` | `Azerty123456789##` |
| Rapide | TheOne | `jcm@jcm.be` | `Azerty123456789##` |
| Rapide | Conseiller externe | `toi@toit.be` | `Azerty123456789##` |

## 4. Comparer les deux espaces

| Entreprise | Côté client | Côté administration |
|---|---|---|
| TechCorp ou TheBest | Consulter la facture annuelle réglée. | Retrouver le paiement réussi et le suivi de la formation. |
| InnovateLabs ou TheOne | Ouvrir la notification de refus et vérifier le solde à payer. | Consulter la tentative échouée et la relance comptable. |
| FutureWorks | Vérifier les 14 jours d’essai et l’absence de facture. | Retrouver l’offre envoyée dans le CRM. |

Les paiements sont simulés localement. Chaque entreprise dispose aussi de structures, de travailleurs, de risques, de dotations en équipements de protection et d’un historique de support.

Pour explorer les tables, lancez `pnpm run prisma:studio`. Consultez le [guide technique des seeds](libs/prisma/src/lib/seed/README.md) pour les volumes détaillés, les périmètres d’accès et le dépannage, ou le [guide de l’administration](apps/frontend/app-admin/README.md) pour les permissions par route.

## Découverte avec un compte personnel

Dans le client, inscrivez-vous sur `/auth/register` puis connectez-vous. Sans organisation, vous arrivez sur `/discovery`. Le menu **Mes entreprises et démo** permet d’y revenir.

- **Ouvrir ma démo** conserve les exemples et les changements dans le stockage de session de l’onglet, séparément par compte. Le changement de rôle et la réinitialisation ne modifient aucun droit, abonnement ou enregistrement métier sur le serveur. Utilisez des données fictives.
- **Créer mon entreprise** crée une entreprise privée en base pour un compte sans adhésion active. Le fondateur devient administrateur de cette entreprise, sans abonnement automatique. Le catalogue des rôles et permissions doit être initialisé par `pnpm entreprise-mgt:seed` ou l’un des deux scénarios ci-dessus.
- **Rejoindre une entreprise** affiche les invitations reçues dans l’application. Un administrateur invite un compte existant par son adresse. Aucun courriel ne part. Le destinataire accepte depuis son espace pour devenir travailleur avec une portée personnelle.

Pour tester le parcours dans Chromium, utilisez une base PostgreSQL locale migrée. Le test ouvre un serveur local temporaire et annule sa transaction à la fin.

```sh
pnpm nx build frontend/app-jcm --configuration=development
DISCOVERY_BROWSER=1 TSX_TSCONFIG_PATH=tsconfig.base.json node --import tsx --test --test-name-pattern=Discovery libs/backend/iam/iam.integration.cjs
```
