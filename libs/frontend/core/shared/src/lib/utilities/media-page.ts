import { computed, linkedSignal, signal, type Signal } from '@angular/core';

export function mediaPage<T extends { fileSize: number }>(items: Signal<T[]>, query: Signal<unknown>) {
  const size = signal(20);
  const requested = linkedSignal({ source: query, computation: () => 0 });
  const index = computed(() => Math.min(requested(), Math.max(0, Math.ceil(total() / size()) - 1)));
  const total = computed(() => items().length);
  const bytes = computed(() => items().reduce((sum, item) => sum + item.fileSize, 0));
  const visible = computed(() => {
    const start = index() * size();
    return items().slice(start, start + size());
  });
  function change(event: { pageIndex: number; pageSize: number }) {
    requested.set(event.pageIndex);
    size.set(event.pageSize);
  }
  return { size, index, total, bytes, visible, change, options: [10, 20, 50, 100] };
}
