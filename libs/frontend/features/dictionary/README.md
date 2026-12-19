# Gestion du dictionnaire

La route `/dictionary` ouvre le tableau de gestion des mots et de leurs traductions. Elle est accessible depuis le menu latéral après authentification. La route `/dictionary/list` affiche les traductions en lecture seule.

Le tableau Angular Material permet de rechercher, trier et paginer les mots. Il permet aussi de créer et modifier les mots et leurs traductions, ainsi que de supprimer définitivement un mot. La suppression virtuelle reste à implémenter.

Le tableau charge les langues, les mots et leurs traductions via Apollo Angular. La création, la modification et la suppression passent par les clients REST de `@fe/dictionary-data-access`. La liste en lecture seule consomme les signaux de `AppStore` fournis par `withDictionariesFeatures`.

- [Accès aux données](data-access/README.md)
- [Fonctionnement du store des dictionnaires](../../stores/src/lib/store-features/dictionaries-features/Dictionaries_README.md)
