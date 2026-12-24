# Données de démonstration Faker et Risk-Mgt

Les deux scripts alimentent le contrat Prisma commun dans une transaction.
Utiliser une **base de développement ou de test vide** indiquée par
`DATABASE_URL`, avec les migrations du dépôt appliquées. Les scénarios créent
des comptes, des rôles et des permissions de démonstration. Les noms et les
courriels de certains comptes sont fixes. Choisir un seul scénario par base.

## Lancement depuis la racine

Sur une base PostgreSQL neuve, lancer `pnpm run start:prisma` une fois pour
générer le contrat et appliquer les migrations. Le démarrage de Docker seul
laisse la base sans tables. Chaque commande de seed vérifie le contrat avant
d'exécuter le script et s'arrête si le schéma manque ou diffère.

1. Exécuter `pnpm run seed-param` pour les langues, domaines et paramètres.
2. Choisir `pnpm run seed-faker` pour un essai rapide ou `pnpm run seed-complete`
   pour le jeu volumineux.
3. Exécuter `pnpm run seed-verify`. La commande affiche les volumes et signale
   les incohérences Risk-Mgt par un code de sortie non nul.

Les deux scénarios complètent automatiquement le catalogue de
`pnpm run risk-mgt:seed`. Cette dernière commande reste utilisable seule pour
initialiser les modèles et permissions sans créer de comptes.

| Données sur une base vide | seed-faker | seed-complete |
|---|---:|---:|
| Entreprises et organisations | 2 | 3 |
| Comptes applicatifs | 4 | 100 |
| Intervenant de plateforme supplémentaire | 1 | 1 |
| Appartenances | 5 | 102 |
| Travailleurs | 5 | 102 |
| Structures | 18 | 27 |
| Risques | 4 | 6 |
| Dotations EPI | 2 | 3 |
| Sessions de support clôturées | 2 | 3 |
| Publications et tâches à faire (todos), chacune | 8 | 1 000 |
| Tâches (tasks) | 16 | 2 000 à 3 000 |

Le scénario complet ajoute aussi profils, adresses, téléphones, commentaires,
tags, images, abonnements et mentions « J’aime ». Les comptes applicatifs
utilisent les identifiants de test des factories `user.ts` et `user-bulk.ts`.
L’intervenant de plateforme ne possède ni mot de passe local ni appartenance.

## Cas à explorer

- Le premier membre interne de chaque entreprise administre celle-ci. Le
  responsable de Liège couvre ses sous-sièges Verviers et Huy avec `SUBTREE`.
  Un travailleur dispose de `SELF` sur ses données.
- Le troisième compte généré est conseiller externe dans toutes les entreprises.
  Il peut modifier les risques du sous-arbre de Verviers et consulter ceux de
  Namur avec un rôle d’auditeur limité à cette structure. Les droits de test
  sont décrits dans [risk-access.ts](factories/risk-access.ts).
- À Verviers, l’atelier occupe une zone du hall A. Le risque de projection
  est lié au meulage. Un intérimaire sans compte reçoit des lunettes de
  protection. Le risque de chute à Namur permet de comparer les périmètres.
- Le Super-Admin de démonstration dispose de `support.request`. Une intervention
  en lecture seule par entreprise a été approuvée par un autre compte puis
  clôturée. Les journaux retracent le cycle et la lecture du risque de Verviers.

Ces scénarios alimentent les tables. Les contrôles d’accès de l’API et les
politiques PostgreSQL restent à valider séparément.
