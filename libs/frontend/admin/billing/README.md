# Facturation de la plateforme

Les routes de `app-admin` chargent les composants de `@fe/admin-billing`. Chaque page possède son modèle HTML, ses styles SCSS et ses tests dans `src/lib`.

| Page | Route |
| --- | --- |
| Tarifs | `/platform/billing/plans` |
| Abonnements et licences | `/platform/billing/subscriptions` |
| Factures et notes de crédit | `/platform/billing/invoices` |
| Paiements et remboursements | `/platform/billing/payments` |
| Configuration de l’émetteur | `/settings` |

Les trois dernières pages lisent le même registre via `/platform/billing/invoices`. Le composant partagé `BillingDocuments` adapte les commandes à la page et aux permissions. Les conditions de gratuité se gèrent dans les abonnements, avec un filtre facultatif `?company=…`.

Exécuter `pnpm nx test admin-billing` et `pnpm nx lint admin-billing` depuis la racine.
