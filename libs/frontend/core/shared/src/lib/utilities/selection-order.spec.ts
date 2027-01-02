import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { selectionOrder } from './selection-order';

describe('selectionOrder', () => {
  it('preserves selection, store order and nulls last without changing the source', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MatSnackBar, useValue: { open: () => undefined } },
      ],
    });
    const rows = [
      { id: 'a', name: 'A' },
      { id: 'b', name: null },
      { id: 'c', name: 'C' },
      { id: 'd', name: 'D' },
    ];
    let ids = ['b', 'c', 'a'];
    let ordered: string[] = [];
    const order = TestBed.runInInjectionContext(() =>
      selectionOrder(
        {
          currentSort: () => ({ active: 'name', direction: 'desc' }),
          selectedIds: () => ids,
          clearSortedSelection: () => {
            ordered = [];
          },
          setSortedSelection: (values) => {
            ordered = values;
          },
        },
        () => rows,
        { selection: 'Selection', sort: 'Sort', store: 'Store' },
      ),
    );
    order.apply('selection');
    expect(ordered).toEqual(['b', 'c', 'a']);
    order.apply('sort');
    expect(ordered).toEqual(['c', 'a', 'b']);
    order.apply('store');
    expect(ordered).toEqual(['a', 'b', 'c']);
    ids = [];
    order.apply('sort');
    expect(ordered).toEqual([]);
  });
});
