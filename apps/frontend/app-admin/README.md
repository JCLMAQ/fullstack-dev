# Administration de la plateforme

Pour démarrer ensemble l’API, l’application client et l’administration, lancer `pnpm start:dev` à la racine du dépôt.

Démarrer le backend NestJS puis lancer `pnpm start:admin:dev` à la racine du dépôt.
L'application répond sur http://localhost:4001 et utilise le proxy commun pour les requêtes `/api`.
L'application client reste sur le port 4000 par défaut. Les deux origines ont des sessions de navigateur distinctes.

## Accès

La connexion utilise IAM. Le menu et les routes consultent les permissions de plateforme renvoyées par `/api/billing/catalog`. Le backend contrôle chaque opération.
Un rôle dans une société ne suffit pas pour accéder à la gestion globale.

| Route | Permission de plateforme |
| --- | --- |
| `/dashboard` et `/notifications` | Au moins une des permissions ci-dessous |
| `/customers` et `/platform/billing/subscriptions` | `billing.subscription.manage` |
| `/platform/billing/plans` | `billing.catalog.read` |
| `/platform/billing/invoices` | `billing.invoice.read` |

Les écritures suivent les contrôles supplémentaires de l'API. Les coordonnées de l’émetteur et les paramètres de paiement sont dans la rubrique des factures.
Les indicateurs du tableau de bord et la recherche d'entreprises reposent sur les abonnements accessibles.

## Vérification et déploiement

- `pnpm nx test frontend/app-admin`
- `pnpm nx build frontend/app-admin`

Servir `dist/apps/frontend/app-admin/browser` sur une origine dédiée, rediriger les routes Angular vers `index.html` et faire suivre `/api` vers NestJS.
Les anciennes URL `/platform/billing/…` de l'application client sont désormais sur cette origine.
