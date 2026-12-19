# Accès aux données du dictionnaire

`@fe/dictionary-data-access` expose les clients HTTP et les contrats utilisés par les écrans du dictionnaire et l’état applicatif.

`WordApiService.tableResource()` exécute le document `DictionaryPage` par lots de
500 mots. La première page inclut les langues, y compris celles sans traduction.
La table attend toutes les pages avant de permettre la modification afin que
la recherche, le tri et la pagination locale portent sur tout le dictionnaire.
Les données sont conservées en mémoire pendant l’affichage du tableau.

Modifier `src/lib/dictionary/services/dictionary.graphql` puis lancer
`pnpm run graphql:codegen` à la racine pour mettre à jour le document typé.
