# Risk-Mgt 1.2 — préparer la préproduction

Le profil de préproduction s’active explicitement avec `RISK_MGT_STAGE=preproduction` dans le processus NestJS. Il écoute sur 127.0.0.1, ignore le fichier .env de développement dans le module de configuration principal, contrôle les paramètres au démarrage et dirige les transports SMTP vers la boucle locale. Il n’effectue aucune publication distante.

## Isolation

- Prévoir une base PostgreSQL distincte avec des données fictives et un compte dédié. Le suffixe du nom est un contrôle de cohérence. Vérifier également l’hôte et les droits du compte.
- Exécuter un collecteur SMTP sans relais, par exemple Mailpit, sur la même boucle locale que NestJS. Le collecteur ne doit pas transmettre de courriel. Son interface de lecture doit rester privée. Le transport de capture utilise SMTP local sans authentification. Sans collecteur disponible, les envois échouent sans bascule vers le SMTP habituel.
- Servir la compilation Angular derrière un proxy HTTPS. Acheminer /api vers NestJS, conserver le corps des notifications Stripe intact et servir index.html pour les routes Angular. Restreindre l’accès à l’environnement aux testeurs. Vérifier les origines et le préfixe public générés pour Angular.
- Injecter les variables dans le processus depuis le gestionnaire de secrets de l’environnement. Garder les secrets hors du client et du dépôt. Renouveler toute ancienne valeur de `API_SECRET` qui aurait été diffusée.

## Configuration du serveur

| Variable | Valeur attendue |
| --- | --- |
| RISK_MGT_STAGE | preproduction |
| NODE_ENV | test |
| API_FRONTEND_URL | Origine HTTPS sans chemin ni barre finale |
| API_FRONTEND_URL_IP | Absente |
| API_BACKEND_PREFIX / API_BACKEND_PORT | api / 3000 par défaut |
| DATABASE_URL | Base PostgreSQL dont le nom se termine par _preprod ou _test |
| JWT_SECRET | Secret aléatoire dédié de 32 caractères minimum |
| JWT_TOKEN_ISSUER / JWT_TOKEN_AUDIENCE | Identifiants dédiés à cet environnement |
| JWT_ACCESS_TOKEN_TTL / JWT_REFRESH_TOKEN_TTL | Durées entières positives en secondes, par exemple 900 et 3600 |
| NEST_SERVER_SWAGGER_ENABLE | 0 |
| PREPROD_SMTP_PORT | Port du collecteur local, par exemple 1025 |
| BILLING_EMAIL_ENABLED | false par défaut dans la recette, true pour tester la file vers le collecteur |
| BILLING_PAYMENT_MODE | LOCAL pour simuler, STRIPE_TEST pour le parcours hébergé |

En mode hébergé, fournir `STRIPE_TEST_SECRET_KEY` et `STRIPE_TEST_WEBHOOK_SECRET` côté serveur. Voir les [événements à configurer](../../../libs/prisma/ENTREPRISE-MGT.md#stripe-checkout-en-environnement-de-test). Le mode LOCAL permet de vérifier les accès avant de configurer Stripe. Utiliser une nouvelle facture lors d’un changement de mode.

## Contrôles avant ouverture

Depuis la racine du dépôt, compiler avec la configuration publique Angular prévue pour la cible. Exécuter les contrôles avec les variables du serveur injectées. La commande de contrôle ne lit aucun secret dans le fichier .env et ne contacte aucun service.

```sh
pnpm nx run-many -t build test -p login tag user auth stores shared iam mails frontend/app-jcm nest-app --skipNxCache &&
pnpm run preprod:check &&
pnpm exec prisma db verify &&
node dist/apps/backend/nest-app/main.js
```

En cas d’écart de schéma, examiner les migrations avant de les appliquer sur la base désignée. Vérifier le catalogue et attribuer les permissions aux seuls comptes de recette. Le contrôle statique recherche plusieurs noms et valeurs sensibles dans les fichiers Angular. Il ne valide ni la connectivité ni la validité des clés.

La [recette automatisée](../../../libs/backend/iam/RECETTE-V1.2.md) s’exécute séparément sur une base jetable. Sur la cible, contrôler également la connexion via HTTPS, le refus d’accès après déconnexion, les courriels dans le collecteur et le retour Checkout avec confirmation signée. Aucun envoi Peppol n’est implémenté. Les exports UBL sont vérifiés localement.
