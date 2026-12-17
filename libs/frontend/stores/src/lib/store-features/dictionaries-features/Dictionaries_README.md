# Store des dictionnaires

`AppStore` intègre `withDictionariesFeatures`. Cette fonctionnalité utilise `withResource` de `@ngrx-toolkit/core` pour exposer une ressource Angular `httpResource` nommée `dictionaries`. Son URL réactive provient de `DictionaryApiService.dictionariesUrl()` et vise `/api/dictionaries/all` avec le préfixe API configuré.

## Signaux publics

| Signal | Valeur |
| --- | --- |
| `dictionariesValue()` | Réponse `DictionariesResponse` avec les dictionnaires par code de langue et la liste des langues |
| `dictionariesIsLoading()` | Indique qu’une requête est en cours |
| `dictionariesError()` | Erreur de la ressource, ou `undefined` |
| `selectedLanguage()` | Code de la langue active |
| `selectedDictionary()` | Traductions de la langue active, avec repli sur le premier dictionnaire disponible |

La valeur initiale de la ressource est `{ dictionaries: {}, languages: [] }`. Le réglage `errorHandling: 'previous value'` conserve la dernière valeur en cas d’erreur. L’intercepteur des dictionnaires journalise l’URL, le statut et le message, puis transmet l’erreur à la ressource.

## Initialisation et actions

À l’initialisation, le store appelle `loadDictionaries()`, sélectionne la langue du navigateur avec un repli sur `en` et la transmet à `TranslateService`.

| Méthode | Effet |
| --- | --- |
| `loadDictionaries()` | Appelle la méthode de rechargement générée par `withResource` |
| `changeLanguage()` | Passe au code de langue suivant parmi les dictionnaires chargés et met à jour `TranslateService` |
| `switchLanguage(language)` | Sélectionne le code fourni et met à jour `TranslateService` |
| `resetDictionaries()` | Vide le code de langue sélectionné à la déconnexion |

Le store contient un point d’extension `withMutations` sans mutation active. Le tableau de gestion écrit via les clients HTTP du dictionnaire.

## Utilisation dans un composant

```ts
import { computed, inject } from '@angular/core';
import { AppStore } from '@fe/stores';

export class DictionaryView {
  private readonly store = inject(AppStore);
  readonly dictionaries = computed(() => this.store.dictionariesValue().dictionaries);
  readonly loading = this.store.dictionariesIsLoading;
  readonly error = this.store.dictionariesError;
}
```

- [Implémentation du store](dictionaries.features.ts)
- [DictionaryApiService](../../../../../features/dictionary/data-access/src/lib/dictionary/services/dictionary-api.service.ts)
- [Intercepteur des erreurs de l’API](../../../../../core/shared/src/lib/interceptors/dictionaries.interceptor.ts)
- [Code source de NgRx Toolkit](https://github.com/ngrx-toolkit/core)
