import { computed, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

type Order = 'selection' | 'store' | 'sort';
interface Selection {
  currentSort(): { active: string; direction: string } | null | undefined;
  selectedIds(): string[];
  clearSortedSelection(): void;
  setSortedSelection(ids: string[]): void;
}

export function selectionOrder<T extends { id: string }>(
  store: Selection,
  items: () => readonly T[],
  messages: Record<Order, string>,
) {
  const snackBar = inject(MatSnackBar);
  const hasActiveSort = computed(() => {
    const sort = store.currentSort();
    return !!(sort?.active && sort.direction);
  });

  function apply(mode: Order) {
    const ids = store.selectedIds();
    if (!ids.length) return store.clearSortedSelection();
    if (mode === 'selection') store.setSortedSelection(ids);
    else {
      const selected = new Set(ids);
      const rows = items().filter((item) => selected.has(item.id));
      const sort = store.currentSort();
      if (mode === 'sort' && sort?.active && sort.direction) {
        const key = sort.active as keyof T;
        rows.sort((a, b) => {
          const left = a[key],
            right = b[key];
          if (left == null) return right == null ? 0 : 1;
          if (right == null) return -1;
          const result = String(left).localeCompare(String(right), undefined, {
            sensitivity: 'base',
          });
          return sort.direction === 'asc' ? result : -result;
        });
      }
      store.setSortedSelection(rows.map((item) => item.id));
    }
    snackBar.open(messages[mode], 'OK', { duration: 2000 });
  }
  return { apply, hasActiveSort };
}
