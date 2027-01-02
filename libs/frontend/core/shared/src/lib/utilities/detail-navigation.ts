import {
  computed,
  effect,
  inject,
  linkedSignal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

type Mode = 'add' | 'view' | 'edit';
type Direction = 'first' | 'previous' | 'next' | 'last';

interface DetailStore extends Record<Direction, () => void> {
  selectedItemId(): string | null;
  setSelectedId(id: string | null): void;
  setSelectedTabIndex(index: number): void;
}

export function detailNavigation(
  store: DetailStore,
  path: string,
  firstId: () => string | undefined,
) {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const params = toSignal(route.paramMap, {
    initialValue: route.snapshot.paramMap,
  });
  const query = toSignal(route.queryParamMap, {
    initialValue: route.snapshot.queryParamMap,
  });
  const id = computed(() => params().get('id'));
  const mode = linkedSignal<Mode>(() => {
    const value = query().get('mode') ?? params().get('mode');
    if (value === 'view' || value === 'edit' || value === 'add') return value;
    return id() ? 'view' : 'add';
  });

  effect(() => {
    const selected = id() ?? (mode() !== 'add' ? firstId() : null);
    if (selected) untracked(() => store.setSelectedId(selected));
  });
  effect(() => {
    const raw = query().get('tab');
    const index = Number(raw);
    if (raw && Number.isInteger(index) && index >= 0)
      untracked(() => store.setSelectedTabIndex(index));
  });

  function merge(queryParams: { mode?: Mode | null; tab?: number }) {
    void router.navigate([], {
      relativeTo: route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  let ready = false;
  queueMicrotask(() => (ready = true));
  function setTab(index: number) {
    if (!ready) return;
    store.setSelectedTabIndex(index);
    merge({ tab: index });
  }
  function setMode(value: Mode) {
    mode.set(value);
    // Removing the query override must not reactivate a matrix edit mode.
    const fallback = params().get('mode') ?? (id() ? 'view' : 'add');
    merge({ mode: value === 'view' && fallback === 'view' ? null : value });
  }
  function move(direction: Direction) {
    store[direction]();
    const next = store.selectedItemId();
    if (next) void router.navigate([path + '/detail', next]);
  }
  return { id, mode, setMode, setTab, move };
}
