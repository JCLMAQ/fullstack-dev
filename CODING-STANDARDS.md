# Conventions de fullstack-dev

## Découpage

- Conserver les frontières Nx définies dans `eslint.config.mjs` et les points d’entrée publics des bibliothèques. Commencer dans la feature propriétaire. Mutualiser lorsqu’un second usage le justifie.
- Le composant affiche, gère les interactions et délègue les opérations métier. Conserver les templates HTML et styles SCSS externes. À partir de 200 lignes, chercher des responsabilités indépendantes avant de découper.
- Placer les appels HTTP, les documents Apollo et la conversion des réponses dans un service. Conserver les paramètres réactifs, l’annulation et les états de chargement, erreur et absence de données. Modifier la source GraphQL et régénérer les types au lieu de retoucher les fichiers générés.
- Côté NestJS, vérifier les droits et le périmètre de l’organisation côté serveur. Tester les refus d’accès. Vérifier les effets d’une migration Prisma sur les données existantes.

## État et formulaires

- Laisser l’état visuel local au composant. Utiliser un SignalStore pour coordonner plusieurs opérations ou partager un état métier. Le fournir au composant, au dialogue ou à la route commune la plus proche. Réserver la racine aux états partagés entre features.
- Exposer des méthodes du store pour les mutations. Préférer computed pour une valeur dérivée et linkedSignal pour un brouillon modifiable. Avant de remplacer un effect, vérifier si une synchronisation impérative ou une réinitialisation est nécessaire.
- Conserver le brouillon Signal Forms dans la vue sauf partage entre étapes. Extraire les validations dans un fichier *.schema.ts de la feature et réutiliser @fe/signalform-utilities. Tester les règles conditionnelles en lecture et en édition.

## Vérification

Exécuter `pnpm nx run @fullstack-dev/source:lint-agentic` pour contrôler tout le frontend et `pnpm nx run @fullstack-dev/source:test-agentic` après une modification du plugin. Les règles ciblent les composants TypeScript hors tests et fichiers générés. Les alertes de taille et d’écriture de signal demandent une revue humaine.

Compléter avec `pnpm nx affected -t lint test build` ou les cibles des projets concernés. Vérifier les parcours modifiés au clavier, le focus, les messages d’erreur et les tests Playwright pertinents. Attendre un résultat observable plutôt qu’un délai fixe. Signaler les contrôles bloqués et les erreurs préexistantes.

## Couverture du plugin ESLint

| Règle | Niveau | Ce qui est détecté dans un composant |
| --- | --- | --- |
| `agentic/no-api-in-component` | Erreur | Injection directe de HttpClient ou Apollo par inject ou constructeur, appel à httpResource |
| `agentic/signal-store` | Erreur | Appel direct à patchState de @ngrx/signals |
| `agentic/signal-form-schema` | Erreur | Fonction de validation anonyme passée directement en deuxième argument de form |
| `agentic/no-signal-write-in-effect` | Avertissement | Appel direct à set ou update sur un signal, linkedSignal ou model du composant dans un effect |
| `agentic/component-max-lines` | Avertissement | Fichier TypeScript de plus de 200 lignes contenant un composant |

En revue, vérifier aussi les appels indirects, les clients GraphQL générés et les schémas nommés définis dans les fichiers de composants. Ces cas échappent aux contrôles ci-dessus.
