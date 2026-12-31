# Démarrage Angular partagé

Les applications client et administration utilisent le même composant racine et la même configuration des services IAM, HTTP, Apollo, traduction et expiration de session. Chaque application fournit ses routes et son menu à `createAppConfig`.

Le script `pnpm run configangular` génère les fichiers dans `src/environments`. L’administration utilise sa propre origine pour les URL du frontend.
