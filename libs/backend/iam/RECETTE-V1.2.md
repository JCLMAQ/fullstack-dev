# Recette Risk-Mgt 1.2 du 30 décembre 2026

**Résultat local favorable.** Les sept migrations ont été appliquées à une base PostgreSQL 19 vierge. Les compilations Angular et NestJS ont réussi sans cache. La recette initiale a été étendue pour la [préproduction](../../../apps/backend/nest-app/PREPRODUCTION.md).

| Parcours | Contrôle effectué |
| --- | --- |
| Souscription | Rejouer une acceptation ne crée pas de deuxième facture. Un devis antérieur à la validation TVA est refusé. |
| Licences et délégations | Deux attributions concurrentes pour une place donnent un seul succès. Les quotas, le périmètre local, les accès gratuits et le retrait des droits sont contrôlés. |
| Fiscalité | Pour 15 € HTVA, le test vérifie 3,15 € de TVA et 18,15 € TVAC. La facture et la note de crédit passent les schémas XSD UBL 2.1. |
| Impayé | Un refus avant échéance conserve l’accès. Le délai de sept jours maintient l’accès métier, le délai nul le suspend après échéance. Le règlement le rétablit. |
| Paiement | Une seule tentative concurrente réussit. Rejouer sa référence ne crée aucune opération supplémentaire. |
| Remboursement | Un crédit de 6,05 € donne lieu à deux restitutions de 3,05 € et 3 €. Le dépassement et le solde périmé sont refusés. |
| Renouvellement | Deux traitements concurrents produisent une seule nouvelle facture. La correction ultérieure du profil conserve le XML initial. |
| Chromium | Sur la facture renouvelée, le lecteur ne voit aucun bouton de paiement et reçoit HTTP 403 en accès direct. Après attribution du droit, le test simule un refus, modifie l’échéance et exécute deux contrôles. Il constate la suspension, paie, vérifie la réactivation, émet une note de crédit de 1 € HTVA et rembourse 1,21 €. Il vérifie le solde et les trois écritures dans PostgreSQL. |
| Notifications | Une demande locale est visible des destinataires autorisés. Deux traitements simultanés ne produisent qu’un envoi simulé. |

## Relance depuis la racine

Préparer une **base jetable** sur 127.0.0.1, migrée avec le catalogue Entreprise-Mgt. Les tests modifient les données et le contrôle des échéances parcourt la base. Définir BILLING_TEST_URL sur cette base. Installer Chromium pour Playwright ou définir BILLING_CHROMIUM avec le chemin de son exécutable. Fournir xmllint et définir UBL_XSD_DIR à la racine contenant maindoc et common.

```sh
pnpm nx run-many -t build test -p login tag user auth stores shared iam mails frontend/app-jcm nest-app --skipNxCache &&
node --test libs/prisma/entreprise-mgt.test.mjs &&
DATABASE_URL="${BILLING_TEST_URL:?Base jetable requise}" \
UBL_XSD_DIR="${UBL_XSD_DIR:?Schémas UBL requis}" \
BILLING_BROWSER=1 TSX_TSCONFIG_PATH=tsconfig.base.json \
node --import tsx --test libs/backend/iam/billing.integration.cjs libs/backend/iam/iam.integration.cjs libs/backend/iam/preproduction.integration.cjs
```

Le navigateur charge Angular depuis un serveur NestJS de test local. Il saisit un mot de passe éphémère, vérifie le profil, effectue les opérations de facturation et se déconnecte via le menu. Le test contrôle par HTTP le rejet d’un mauvais mot de passe, la rotation du jeton de renouvellement et la révocation. Une autre suite teste le second facteur au niveau du service.

Une capture SMTP locale reçoit deux messages fictifs. Le webhook traite une notification signée sans référence de paiement et rejette son corps modifié. Les tests de concurrence et la souscription appellent directement les contrôleurs. Stripe hébergé, les relais externes et la transmission Peppol restent hors de cette recette. La validation XSD ne couvre pas toutes les règles métier Peppol.

## Résultat de la préparation de préproduction

Le 30 décembre 2026, 138 tests Nx sans cache, 7 tests du schéma et 5 tests d’intégration ont réussi. L’API NestJS compilée a également été démarrée sur une copie PostgreSQL isolée. Le profil a répondu 401 avant connexion, 200 après authentification et 401 après déconnexion. Le catalogue a répondu 200 pendant la session. Le contrôle a rejeté le paquet antérieur puis accepté la compilation corrigée avec une configuration temporaire. Aucun environnement distant n’a été déployé.
