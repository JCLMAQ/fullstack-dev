---
name: ngrx-signalstore
description: Create, refactor and test NgRx SignalStore features in this Nx workspace. Use for @ngrx/signals, signalStoreFeature, entity collections, rxMethod, @ngrx-toolkit/core resources, mutations and undo/redo. Excludes classic reducer-based NgRx Store.
---

# NgRx SignalStore in this workspace

Inspect the owning Nx library, its providers and tests. Check installed exports in @ngrx/signals and @ngrx-toolkit/core when changing APIs. For GitHub agent workflows, see `.github/agents/signal-store.agent.md`.

## Choose scope and composition

- Keep transient UI state in the component. For shared feature state, look under `libs/frontend/features/{domain}/src/lib/store/`. Match the nearest store's filenames and test runner.
- Provide the store at the component or route boundary that owns its lifetime. Reserve root scope for state shared across the application.
- Define state and injected dependencies before features that consume them. Use withProps for shared dependencies, prefix private members with an underscore and derive values with withComputed. Update protected state through store methods using patchState.
- Inspect @fe/store-features for selection, filtering, sorting and pagination before implementing custom features. Use signalStoreFeature to compose reusable behavior with explicit input requirements.

## Local collections

Use withEntities for a local collection. For named collections, pass the same entityConfig to the feature and its updaters. Derive selections by ID so a removed entity cannot leave a stale object in state.

```typescript
import { computed } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals';
import { setAllEntities, withEntities } from '@ngrx/signals/entities';

interface Task { id: string; done: boolean }

export const TaskStore = signalStore(
  withEntities<Task>(),
  withComputed(({ entities }) => ({
    remaining: computed(() => entities().filter(task => !task.done).length),
  })),
  withMethods(store => ({
    replace(tasks: Task[]) {
      patchState(store, setAllEntities(tasks));
    },
  })),
);
```

## Remote collections

Read `libs/frontend/features/todo/src/lib/store/todo-store.ts` and its sibling `todo-store-mutations.ts` for the resource and mutation patterns. Import withEntityResources, withMutations and optional withUndoRedo from @ngrx-toolkit/core. Register each collection once. A resource-backed collection already provides entity state.

Keep request parameters reactive and handle absent IDs, loading, errors and empty results. Decide whether mutations update local entities or reload the resource. Check rollback on optimistic failure. Use rxMethod from @ngrx/signals/rxjs-interop when stream semantics such as debouncing or switching requests are required.

## Verification

Inject a fresh store through TestBed for each test. Mock service boundaries and exercise public methods. Check derived values after replacement and removal, request failure, retry and stale responses where relevant. Reserve unprotected from @ngrx/signals/testing for fixture setup. Run the owning project's test target via pnpm nx.
