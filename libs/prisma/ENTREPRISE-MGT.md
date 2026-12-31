# Entreprise-Mgt

Entreprise-Mgt partage le contrat Prisma 8, la connexion et les migrations du serveur.
Les dix domaines de la [structure de gestion entreprise](https://chatgpt.com/share/6b2cea60-ede4-83eb-b9c9-b48a48c6adab)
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
Elle crée sept rôles de plateforme, dix modèles de rôles locaux, trente et une
permissions d’entreprise et dix permissions de plateforme, dont `crm.manage` pour les entreprises et clients. Elle ne modifie aucun profil existant et ne crée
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

## Risk-Mgt 1.2 et facturation

Après migration, `pnpm run entreprise-mgt:seed` initialise les six tarifs indicatifs
en EUR HTVA. Une nouvelle publication conserve les versions précédentes.
Les conditions de chaque offre sont rattachées à son prix. Le contrat courant
référence ce prix et porte le quota global de l’entreprise. Les licences
nominatives sont uniques par appartenance. Un retrait conserve les événements.

Le menu **Abonnements et licences** ouvre `/billing`. Tout compte connecté
peut comparer les prix publiés. Les actions nécessitent des permissions explicites.

| Périmètre | Permissions |
|---|---|
| Entreprise, contrat | `subscription.read` pour accéder aux simulations, avec `subscription.accept` pour souscrire et `subscription.change` pour modifier |
| Entreprise, licences | `license.read`, `license.assign`, `license.revoke` |
| Entreprise, factures | `invoice.read` et, pour saisir les coordonnées, `invoice.profile` |
| Plateforme, catalogue | `billing.catalog.read`, `billing.catalog.publish` |
| Plateforme, consultation des contrats et factures | `billing.subscription.manage`, `billing.invoice.read` |

L’initialisation du catalogue ne confère aucun droit aux comptes existants.
Le jeu de données de démonstration inclut les permissions commerciales
dans les nouveaux rôles locaux COMPANY_ADMIN. Les engagements financiers restent limités au périmètre COMPANY.
Les licences payantes peuvent être gérées localement sur délégation. Pour un endpoint métier avancé, préciser
la fonctionnalité en plus des permissions, par exemple
`@CompanyAccess({ permissions: ['report.export'], feature: 'report.advanced' })`.

Les simulations sont valables dix minutes au maximum, jusqu’au changement
de jour UTC. Le calcul se fait en centimes et le prorata sur jours calendaires
UTC, avec arrondi au centime supérieur à partir d’un demi-centime.
Les mois courts se terminent au dernier jour disponible. Un essai dure
14 jours. Une acceptation de renouvellement couvre une seule période suivante.
NestJS traite les échéances toutes les minutes. Si le quota demandé est
insuffisant, le contrat expire et le journal signale le blocage. Aucune
licence n’est retirée automatiquement. Chaque facture interne contient une
ligne HTVA figée. Aucun débit externe n’est déclenché.

La [recette 1.2](../backend/iam/RECETTE-V1.2.md) décrit les résultats et la relance avec Chromium.

Le test de facturation crée des données et exige une base PostgreSQL jetable
sur 127.0.0.1, migrée et initialisée avec le catalogue. Renseigner
`BILLING_TEST_URL` pour cette base avant d’exécuter la commande.

```sh
TSX_TSCONFIG_PATH=tsconfig.base.json node --import tsx --test libs/backend/iam/billing.integration.cjs
```

### Répartir les places et déléguer la gestion

Dans **Abonnements et licences**, ouvrir une entreprise avec `license.read`.
La permission `license.allocate` permet de réserver des places sur les structures.
Les quotas des enfants sont déduits du premier ancêtre doté d’un quota positif,
ou du quota central en l’absence d’un tel ancêtre. Un siège de 40 places dont
les enfants ont 25 et 15 places n’a plus de place directement disponible.
Une réduction du contrat à l’échéance est bloquée si elle ne couvre plus
les réservations et les licences centrales.

Dans **Délégations de gestion**, choisir un membre actif et une structure.
La délégation nécessite `license.delegate`, `role.assign` et les permissions
transmises. Elle accorde `license.read`, `license.assign`, `license.revoke` et
`license.request`. Deux options permettent d’étendre le périmètre aux descendants
(SUBTREE) et de transmettre `license.allocate` pour répartir les places entre
les enfants directs. La révocation ferme cette délégation sans retirer les
licences déjà attribuées. Les autres rôles IAM du membre restent indépendants.

Le gestionnaire ouvre **Mes structures** pour traiter chaque site. Seuls
les membres liés à un travailleur affecté au site à la date courante sont
proposés. Une licence existante dans un autre périmètre bloque une seconde
attribution. Le gestionnaire central peut retirer la licence si le membre
a quitté le site. Les demandes de places figurent dans l’historique central et alertent les responsables de la répartition. Elles ne changent pas le contrat.

### Activer les accès gratuits

Dans **Administration de la plateforme → Contrats**, un titulaire de
`billing.subscription.manage` indique les deux plafonds, la durée maximale
et la référence de l’accord. Les valeurs initiales sont nulles (zéro accès).
Une réduction incompatible avec les licences en cours est refusée.

Au niveau entreprise, `license.exempt` complète `license.assign` et
`license.revoke` pour gérer les invités GUEST et les exemptions EXEMPT.
Les deux catégories exigent une justification et expirent au plus tard
à la fin de la période. Elles sont limitées à la lecture des risques,
dangers et équipements autorisés par IAM. Le rôle ne peut pas rétablir
l’écriture, l’export ou l’administration dans ce contexte.
Après expiration, le compteur gratuit est libéré et la licence expirée
reste visible pour retrait. La conversion d’une licence gratuite active
en PAID utilise une place centrale disponible, sans achat. Les opérations
sont journalisées dans BillingEvent.

### TVA, factures et notes de crédit

La plateforme gère un émetteur belge unique et des clients professionnels
identifiés à la TVA. Les montants sont en euros. Les permissions ci-dessous
sont explicites et ne sont pas ajoutées aux comptes existants par le seed.

1. Un gestionnaire disposant de `billing.invoice.read` et `billing.tax.manage`
   ouvre **Administration de la plateforme → Factures** et renseigne
   l’émetteur. Vérifier son numéro de TVA avant la première sauvegarde,
   car ce numéro est ensuite fixe. Le formulaire propose 30 jours de paiement,
   modifiables de 0 à 365 jours.
2. Dans **Abonnements et licences → entreprise → Mes coordonnées de facturation**,
   un titulaire de `invoice.read` et `invoice.profile` saisit la raison sociale,
   l’adresse, la TVA, le contact et la référence acheteur. Le numéro belge
   est contrôlé localement et sert à construire l’identifiant Peppol 0208.
   Pour les autres pays, renseigner explicitement le schéma et l’identifiant.
3. Le gestionnaire fiscal vérifie et valide la fiche dans **Factures**.
   Le taux est saisi explicitement pour le régime taxable S. L’exonération E
   et l’autoliquidation AE requièrent un motif et donnent une TVA nulle.
   Toute modification du client annule la validation pour les futures pièces.
   La TVA est arrondie au centime le plus proche, les demi-centimes vers le haut.
   Les devis sont recalculés à l’acceptation.
4. Le démarrage payant, l’ajout de places et le renouvellement génèrent
   une pièce numérotée si les deux fiches sont prêtes. Sinon, seule la ligne
   interne HTVA est conservée. Les lignes historiques restent inchangées.
   Avec `billing.invoice.read` et `billing.invoice.issue`, contrôler la date,
   le régime et le client avant d’émettre manuellement une ligne en attente.
5. Avec `billing.invoice.read` et `billing.invoice.credit`, saisir un montant
   HTVA et un motif sur la facture émise. La note de crédit reprend les données
   originales. Un solde dépassé ou périmé et les fractions qui introduiraient
   un écart de TVA sont refusés. Aucun remboursement bancaire n’est déclenché.

Les séries FAC et NC sont distinctes et annuelles, selon la date à Bruxelles.
Les compteurs sont transactionnels. Le document FiscalDocument conserve les
parties, la prestation, le régime, les montants et la référence de correction.
Le moteur interne est la source de ces pièces. Stripe Checkout ne génère pas de seconde facture dans ce parcours.

Le téléchargement XML cible [Peppol BIS Billing, facture](https://docs.peppol.eu/poacc/billing/3.0/syntax/ubl-invoice/tree/)
et [note de crédit](https://docs.peppol.eu/poacc/billing/3.0/syntax/ubl-creditnote/tree/).
Pour contrôler les exemples avec `xmllint`, fournir au test d’intégration
`UBL_XSD_DIR` pointant vers le dossier xsd d’UBL 2.1, contenant maindoc et common.
La validation XSD ne couvre pas les règles métier. Avant envoi, vérifier
les mentions fiscales, les identifiants TVA, l’inscription des parties,
les règles EN 16931 et Peppol applicables et le raccordement à un point d’accès.
Le logiciel ne transmet pas les fichiers au réseau et ne consulte pas VIES.
Voir les [informations belges sur la facturation structurée](https://efacture.belgium.be/fr/FAQ/questions-generales-b2b).

### Notifications de facturation

La cloche ouvre `/notifications`. La liste et le compteur sont actualisés
chaque minute. L’utilisateur peut filtrer les non-lues et marquer une
notification comme lue. Le serveur vérifie l’appartenance et les droits
actuels lors de la lecture et avant l’envoi de chaque courriel.

| Événement | Destinataire |
|---|---|
| Demande de places | Gestionnaire central avec `license.allocate` |
| 80 % des places payantes ou épuisement du quota | `license.read` au niveau entreprise |
| Délégation accordée, attribution, conversion, retrait | Membre concerné |
| Fin d’accès gratuit | Titulaire et responsables avec `license.exempt` au niveau entreprise |
| Facture interne créée | `invoice.read` au niveau entreprise |
| Essai, échéance, retard, renouvellement bloqué, réduction incompatible | `subscription.read` au niveau entreprise |

Les alertes liées aux commandes sont enregistrées dans la transaction.
NestJS vérifie les échéances au démarrage puis toutes les quinze minutes.
La première vérification dans chaque fenêtre crée un rappel unique par
destinataire. Les fenêtres commencent à J-30 et J-7 pour les contrats
annuels, à J-7 et J-1 pour les essais, contrats mensuels, accès gratuits
et fins de grâce. Une expiration d’accès gratuit est détectée jusqu’à
24 heures après son échéance. Les heures affichées dans les messages
sont celles de Bruxelles.

Les courriels sont désactivés par défaut. Pour les activer, configurer
`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_NOREPLY_USER` et `EMAIL_NOREPLY_PWD`
dans la configuration SMTP existante, puis définir
`BILLING_EMAIL_ENABLED=true` dans l’environnement NestJS et redémarrer.
Seules les nouvelles notifications sont alors mises en file. Le serveur
traite jusqu’à 50 messages par passage, avec cinq tentatives au maximum
espacées de dix minutes après échec. La remise SMTP n’est pas garantie
exactement une fois si le processus s’interrompt après acceptation SMTP.
Le test d’intégration simule le transport de courriel.

## Paiements de test

Utiliser une entreprise et une base de test. Les simulations enregistrent des
écritures persistantes et peuvent modifier les accès de cette entreprise.
NestJS utilise le simulateur local par défaut avec `NODE_ENV=development` ou
`test`. Pour le désactiver, définir `BILLING_PAYMENT_MODE=OFF`. En dehors de
ces deux environnements, les paiements sont désactivés.

1. Dans l’aperçu de l’abonnement, ouvrir une facture émise avec un solde
   positif. Le payeur doit avoir `invoice.read` et `invoice.pay` au niveau
   entreprise. Simuler un refus puis un succès. Le serveur calcule le solde
   TVAC à partir des pièces et des règlements confirmés.
2. Pour tester une restitution, émettre une note de crédit sur la facture
   payée. Dans les factures de la plateforme, un utilisateur disposant de
   `billing.invoice.read` et `billing.payment.refund` peut rembourser tout
   ou partie du trop-perçu. Aucun remboursement n’est automatique.
3. Avec `billing.invoice.read` et `billing.payment.manage`, activer si nécessaire
   le suivi des impayés pour cette entreprise. Il est désactivé par défaut.
   Le délai de 0 à 90 jours commence à minuit à Bruxelles le lendemain de la
   plus ancienne échéance impayée. Le serveur vérifie chaque minute les
   échéances. Pendant le délai, le statut PAST_DUE préserve les accès métier
   sous réserve des autres règles du contrat. À son terme, SUSPENDED les
   bloque. La régularisation ou la désactivation du suivi lève uniquement
   la restriction créée par ce mécanisme. Les alertes de test restent internes.

### Stripe Checkout en environnement de test

Configurer les variables suivantes sur le serveur et redémarrer NestJS.
Utiliser uniquement des [données de test Stripe](https://docs.stripe.com/testing).

| Variable | Valeur |
| --- | --- |
| `BILLING_PAYMENT_MODE` | `STRIPE_TEST` |
| `STRIPE_TEST_SECRET_KEY` | Clé de test commençant par `sk_test_` |
| `STRIPE_TEST_WEBHOOK_SECRET` | Secret de signature du point de réception de test |
| `API_FRONTEND_URL` | Origine HTTPS du client ou adresse HTTP locale |

Diriger les événements `checkout.session.completed`, `checkout.session.expired`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
`payment_intent.payment_failed`, `refund.updated` et `refund.failed` vers
`POST /api/billing/stripe-test/webhook` (adapter le préfixe de l’API).
Le serveur [vérifie la signature](https://docs.stripe.com/webhooks/signature)
sur le corps brut puis interroge Stripe. Le retour navigateur ne confirme
aucun règlement. Actualiser les règlements pour suivre une opération différée.

Le parcours propose un règlement ponctuel par carte ou SEPA. Risk-Mgt
ne stocke aucune donnée de carte. Utiliser une nouvelle facture pour changer
de simulateur après un encaissement. Une opération en attente bloque une
seconde tentative. Le serveur la revérifie chaque minute avec la même
[clé d’idempotence](https://docs.stripe.com/api/idempotent_requests).
Si la création reste incertaine sans référence distante après 23 heures,
rapprocher manuellement la tentative avec les opérations Stripe avant toute
relance. Avant exploitation commerciale, prévoir le passage en production
du prestataire et valider le processus fiscal avec le responsable comptable.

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
