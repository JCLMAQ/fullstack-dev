# Stores frontend

`@fe/stores` expose `AppStore` ainsi que les fonctionnalités d’authentification et de dictionnaire. Le store applicatif assemble ses fonctionnalités avec `@ngrx/signals` et utilise les extensions de `@ngrx-toolkit/core`.

```ts
import { withMutations, withResource } from '@ngrx-toolkit/core';
```

[Chargement des dictionnaires et signaux exposés par AppStore](src/lib/store-features/dictionaries-features/Dictionaries_README.md)

## Tests unitaires

```sh
pnpm nx test stores
```
