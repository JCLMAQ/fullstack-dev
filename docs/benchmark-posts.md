# Comparaison REST et GraphQL sur les posts

## Phase 4 bis — sélection Prisma selon les champs demandés

Le serveur construit désormais une sélection Prisma à partir des champs GraphQL
autorisés, après résolution des alias, fragments et directives conditionnelles.
Il garde les filtres de propriétaire et de suppression. Quand aucun champ
scalaire n’est demandé, il sélectionne l’identifiant pour matérialiser la ligne.
Le collecteur de champs utilise `collectSubfields`, une API interne de GraphQL.js 16.
Vérifier sa compatibilité en cas de changement de version.

### Comparaison avec les sept scénarios initiaux

Deux séries locales de 300 requêtes par scénario sur les mêmes 20 propriétaires,
avec 20 tours de chauffe. Les valeurs séparées par une barre indiquent les deux
séries. Les corps HTTP restent identiques en taille et le pilote reçoit un seul
appel SQL par requête. La route REST de test avec relations utilise maintenant
une sélection explicite équivalente à celle de GraphQL.

| Lecture | Médiane initiale (ms) | Médiane après (ms) | p95 après (ms) | Total HTTP (o) |
|---|---:|---:|---:|---:|
| Liste REST actuelle | 1,10 / 1,03 | 1,04 / 1,02 | 1,67 / 1,60 | 6 132 |
| Liste REST avec sélection | 0,81 / 0,74 | 0,75 / 0,73 | 1,30 / 1,12 | 2 158 |
| Liste GraphQL | 0,95 / 0,88 | 0,87 / 0,85 | 1,52 / 1,33 | 2 625 |
| Détail REST actuel | 0,65 / 0,59 | 0,61 / 0,59 | 0,94 / 0,89 | 1 171 |
| Détail REST avec relations | 1,61 / 1,50 | 1,53 / 1,54 | 2,30 / 2,14 | 1 367 |
| GraphQL avec identifiant et titre | 1,70 / 1,60 | 0,71 / 0,69 | 1,32 / 1,04 | 983 |
| GraphQL avec relations | 1,73 / 1,60 | 1,62 / 1,61 | 2,58 / 2,21 | 2 085 |

Le détail minimal évite toutes les relations. Sa médiane baisse d’environ 57 %
sur ces séries. Le détail complet conserve une latence comparable.

### Fiche Angular

Le script inclut désormais un huitième scénario avec le document généré pour
Angular. La fiche demande `tagsCount` et `categoriesCount` directement. Les listes
restent disponibles pour les clients qui demandent leurs éléments. À chaque tour,
le script compare les compteurs aux longueurs des listes filtrées et vérifie
les autres champs. Deux nouvelles séries de 300 mesures par scénario donnent
les résultats suivants.

| Requête sur le serveur optimisé | Médiane (ms) | p95 (ms) | Envoi (o) | Réponse (o) | Total (o) | SQL |
|---|---:|---:|---:|---:|---:|---:|
| Ancienne fiche avec listes | 1,59 / 1,65 | 2,34 / 2,25 | 997 | 1 088 | 2 085 | 1 |
| Fiche avec compteurs | 1,54 / 1,59 | 2,24 / 2,30 | 909 | 1 006 | 1 915 | 1 |

La fiche économise 170 octets par échange (8,2 %). Le p95 varie dans les deux
sens. Ces mesures locales ne démontrent pas un gain de latence en production.

## Phase 4 — référence avant optimisation

Mesures locales du 19 décembre 2026. Deux séries de 300 requêtes par scénario,
après 20 tours de chauffe par série. Les deux valeurs de chaque colonne de
latence correspondent aux séries 1 et 2, dans cet ordre. Le p95 est le délai
sous lequel 95 % des requêtes ont répondu.

| Lecture | Médiane (ms) | p95 (ms) | Envoi (o) | Réponse (o) | Total (o) | Appels SQL |
|---|---:|---:|---:|---:|---:|---:|
| Liste REST actuelle | 1,10 / 1,03 | 2,44 / 1,77 | 402 | 5 730 | 6 132 | 1 |
| Liste REST avec sélection des champs | 0,81 / 0,74 | 1,74 / 1,52 | 354 | 1 804 | 2 158 | 1 |
| Liste GraphQL | 0,95 / 0,88 | 2,34 / 1,61 | 506 | 2 119 | 2 625 | 1 |
| Détail REST actuel, sans relations | 0,65 / 0,59 | 1,52 / 0,98 | 386 | 785 | 1 171 | 1 |
| Détail REST avec relations | 1,61 / 1,50 | 3,45 / 2,10 | 393 | 974 | 1 367 | 1 |
| Détail GraphQL limité à l’identifiant et au titre | 1,70 / 1,60 | 3,65 / 2,33 | 566 | 417 | 983 | 1 |
| Détail GraphQL avec relations | 1,73 / 1,60 | 3,79 / 2,65 | 997 | 1 088 | 2 085 | 1 |

### Interprétation initiale

- Pour dix posts, GraphQL réduit le trafic HTTP de 57 % face à la liste REST
  actuelle. REST avec les mêmes trois champs réduit ce trafic de 65 %.
  La sélection des champs explique le gain. La liste Angular actuelle utilise
  aussi le contenu pour filtrer et d’autres champs pour le tri. Passer à ces
  trois champs obligerait à adapter ces fonctions.
- À données métier égales, le détail GraphQL avec relations ajoute 718 octets
  par échange et 0,10 à 0,12 ms de latence médiane face à la route REST de test.
  Le détail REST existant ne charge pas ces relations et la route des commentaires
  renvoie 501 pour un post existant. Il ne constitue donc pas une comparaison
  équivalente.
- Réduire la sélection GraphQL au titre et à l’identifiant divise le trafic
  total par deux, sans réduction sensible du délai. Le resolver appelait alors
  `postDetail`, qui inclut le propriétaire, les tags, les catégories et les
  compteurs. La phase 4 bis ci-dessus mesure la sélection dynamique.
- Un seul appel au pilote PostgreSQL par requête dans tous les cas. La liste
  ne demande aucune relation imbriquée. Ces résultats ne permettent pas de
  conclure sur une liste avec relations, ni sur les performances en charge.

## Reproduction et limites

Exécuter `pnpm run graphql:benchmark` deux fois depuis la racine du dépôt.
Le [script](../scripts/benchmark-posts.ts) lit `DATABASE_URL` via dotenvx et
accepte une base locale sur localhost ou 127.0.0.1. Il active la lecture seule
et sélectionne jusqu’à 20 propriétaires ayant exactement dix posts non supprimés
pour comparer les mêmes listes, même en cas d’égalité des dates de création.
Les mesures ci-dessus couvrent 20 propriétaires et leur post le plus récent.
Aucune donnée de test n’est créée.

Le serveur NestJS temporaire écoute sur la boucle locale avec un port aléatoire.
Il utilise le contrôleur REST, le resolver GraphQL, le service Posts, Prisma,
PostgreSQL et le garde JWT du dépôt. Les deux routes REST de comparaison
appellent les mêmes méthodes de service que GraphQL et existent uniquement
dans le script. Le module de test est exécuté par ts-node sans compilation de
l’application complète. Les erreurs de compilation Prisma présentes lors des
mesures ont depuis été corrigées. Le serveur compilé a également été vérifié
séparément sur PostgreSQL local.

Les requêtes sont séquentielles, avec rotation de l’ordre des scénarios,
connexion HTTP/1.1 réutilisée et JWT de test. Chaque tour vérifie l’égalité
des champs communs. Le scénario `graphqlAngular` utilise le document Angular généré,
et `graphqlDetail` conserve celui de la phase 4. Les deux incluent les champs `__typename` d’Apollo. La latence inclut la réception du corps,
sans le traitement Angular. Les octets sont les moyennes mesurées sur la
connexion HTTP, en-têtes inclus, sans compression ni TLS. Le compteur relève
les appels à `pg.Client.query` dans le processus isolé, hors sélection initiale
des données. Il ne mesure pas le coût interne du plan SQL.
