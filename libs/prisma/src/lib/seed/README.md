# Données de démonstration Faker et Entreprise-Mgt

Les deux scripts alimentent le contrat Prisma commun dans une transaction.
Utiliser une **base de développement ou de test vide** indiquée par
`DATABASE_URL`, avec les migrations du dépôt appliquées. Les scénarios créent
des comptes, des rôles et des permissions de démonstration. Les noms et les
courriels de certains comptes sont fixes. Choisir un seul scénario par base.

## Lancement depuis la racine

Pour utiliser PostgreSQL en local, démarrer Docker avec `pnpm run db:docker:up`.
Sur une base neuve, lancer `pnpm run start:prisma` une fois pour
générer le contrat et appliquer les migrations. Le démarrage de Docker seul
laisse la base sans tables. Chaque commande de seed vérifie le contrat avant
d'exécuter le script et s'arrête si le schéma manque ou diffère.

1. Exécuter `pnpm run seed-param` pour les langues, domaines et paramètres.
   Pour ajouter le dictionnaire en anglais, français, allemand et néerlandais,
   lancer ensuite `pnpm run seed-dictionaries` (facultatif).
2. Choisir `pnpm run seed-faker` pour un essai rapide ou `pnpm run seed-complete`
   pour le jeu volumineux.
3. Exécuter `pnpm run seed-verify`. La commande affiche les volumes et signale
   les incohérences Entreprise-Mgt par un code de sortie non nul.
   Pour explorer les données, ouvrir Prisma Studio avec `pnpm run prisma:studio`.

Les deux scénarios complètent automatiquement le catalogue de
`pnpm run entreprise-mgt:seed`. Cette dernière commande reste utilisable seule pour
initialiser les modèles et permissions sans créer de comptes.

| Données sur une base vide | seed-faker | seed-complete |
|---|---:|---:|
| Entreprises et organisations | 2 | 3 |
| Logos et thèmes clair/sombre | 2 | 3 |
| Comptes applicatifs | 4 | 100 |
| Comptes de plateforme (admin et support) | 2 | 2 |
| Contacts CRM et abonnements, chacun | 2 | 3 |
| Interactions CRM | 4 | 6 |
| Licences attribuées | 5 | 102 |
| Factures et tentatives de paiement, chacune | 2 | 2 |
| Appartenances | 5 | 102 |
| Travailleurs | 5 | 102 |
| Structures | 18 | 27 |
| Risques | 4 | 6 |
| Dotations EPI | 2 | 3 |
| Sessions de support clôturées | 2 | 3 |
| Publications et tâches à faire (todos), chacune | 8 | 1 000 |
| Tâches (tasks) | 16 | 2 000 à 3 000 |

Sur une base de démonstration déjà peuplée, après migration, exécutez
`pnpm run seed-branding` pour ajouter les identités visuelles manquantes.
La commande conserve les réglages existants, y compris les suppressions volontaires.
Les deux scénarios créent automatiquement les logos WebP et les palettes claires
et sombres. Dans le client, ouvrez le menu de l’entreprise puis **Identité visuelle**
avec un compte administrateur de cette entreprise.

Le scénario complet ajoute aussi profils, adresses, téléphones, commentaires,
tags, images, abonnements et mentions « J’aime ». Il crée aussi les affectations
`UserTodoLink` et `UserTaskLink`.

Les comptes applicatifs d’un même scénario partagent un mot de passe de test
défini dans [user.ts](factories/user.ts) ou [user-bulk.ts](factories/user-bulk.ts).
Ces scripts enregistrent à la fois le hachage bcrypt et le mot de passe de
test en clair dans `passWordFaker`. Réserver ces comptes au développement.
L’intervenant de plateforme ne possède ni mot de passe local ni appartenance.

## Connexion aux deux applications

Après le seed, lancer `pnpm start:dev` et ouvrir le [client](http://localhost:4000)
et l’[administration](http://localhost:4001). Utiliser ces identifiants uniquement
sur une base isolée. Garder les envois de courriels désactivés.

| Scénario | Espace | Courriel | Mot de passe |
|---|---|---|---|
| Les deux | Administration | `admin@example.test` | `DemoAdmin!2026` |
| Rapide | TheBest | `alice@prisma.io` | `Azerty123456789##` |
| Rapide | TheOne | `jcm@jcm.be` | `Azerty123456789##` |
| Complet | TechCorp | `demo-1@example.test` | `Pwd!123456` |
| Complet | InnovateLabs | `demo-2@example.test` | `Pwd!123456` |
| Complet | FutureWorks | `demo-6@example.test` | `Pwd!123456` |

Le rôle `DEMO_ADMIN` ouvre le CRM, les tarifs, les abonnements, les factures,
les paiements et les paramètres. Ce compte n’appartient à aucune entreprise.
Les administrateurs clients voient les données de leur entreprise. Le conseiller
externe utilise `toi@toit.be` ou `demo-3@example.test` avec le mot de passe client
du scénario correspondant.

- TheBest et TechCorp ont une facture annuelle réglée.
- TheOne et InnovateLabs ont une facture mensuelle à régler après un refus.
- FutureWorks a reçu une offre et bénéficie de 14 jours d’essai sans facture.

Les paiements sont simulés en local. Chaque entreprise a un contact, deux
interactions avec une relance, un profil de facturation, un quota de deux
places à Liège et une notification non lue. Lancer `seed-verify` juste après
le chargement, avant de lire les notifications ou de modifier les contrats.

## Ajuster le scénario complet

Dans [seed-complete.ts](seed-complete.ts), les options de `createBulkUsers`
fixent le nombre de comptes (100), d’adresses (2) et de téléphones (2) par compte.
Conserver au moins six comptes avec la répartition actuelle. Les comptes sont
répartis à tour de rôle entre trois entreprises. Le troisième est conseiller
externe et le sixième est le premier administrateur interne de la troisième entreprise.

Les boucles de ce script créent par compte 10 publications avec 1 à 3 commentaires
chacune, 10 listes de tâches avec 2 ou 3 tâches chacune et 3 à 5 stories illustrées.

## Cas à explorer

- Le premier membre interne de chaque entreprise administre celle-ci. Le
  responsable de Liège couvre ses sous-sièges Verviers et Huy avec `SUBTREE`.
  Un travailleur dispose de `SELF` sur ses données.
- Le troisième compte généré est conseiller externe dans toutes les entreprises.
  Il peut modifier les risques du sous-arbre de Verviers et consulter ceux de
  Namur avec un rôle d’auditeur limité à cette structure. Les droits de test
  sont décrits dans [entreprise-mgt-access.ts](factories/entreprise-mgt-access.ts).
- À Verviers, l’atelier occupe une zone du hall A. Le risque de projection
  est lié au meulage. Un intérimaire sans compte reçoit des lunettes de
  protection. Le risque de chute à Namur permet de comparer les périmètres.
- Le Super-Admin de démonstration dispose de `support.request`. Une intervention
  en lecture seule par entreprise a été approuvée par un autre compte puis
  clôturée. Les journaux retracent le cycle et la lecture du risque de Verviers.

Ces scénarios alimentent les tables. Les contrôles d’accès de l’API et les
politiques PostgreSQL restent à valider séparément.

## Dépannage

- **Connexion impossible** — vérifier que PostgreSQL est démarré et que
  `DATABASE_URL` désigne la base de test prévue.
- **Table absente ou contrat différent** — exécuter `pnpm run prisma:db:verify`.
  Si les fichiers générés sont obsolètes, lancer `pnpm run prisma:generate`.
  Si des migrations manquent sur la base de test, appliquer `pnpm run prisma-migrate`
  puis vérifier de nouveau avant de relancer le seed.
- **Contrainte d’unicité** — vérifier si un scénario a déjà créé les comptes.
  Pour essayer l’autre scénario, préparer une autre base vide et reprendre
  les étapes de lancement.
