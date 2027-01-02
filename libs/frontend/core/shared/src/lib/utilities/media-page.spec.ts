import { signal } from '@angular/core';
import { mediaPage } from './media-page';

describe('mediaPage', () => {
  it('changes pages reactively and starts new searches on the first page', () => {
    const files = signal([{ fileSize: 2 }, { fileSize: 4 }, { fileSize: 8 }]);
    const search = signal('');
    const page = mediaPage(files, search);
    expect(page.bytes()).toBe(14);
    expect(page.visible()).toHaveLength(3);
    page.change({ pageIndex: 1, pageSize: 2 });
    expect(page.visible()).toEqual([{ fileSize: 8 }]);
    search.set('photo');
    expect(page.index()).toBe(0);
    expect(page.visible()).toEqual([{ fileSize: 2 }, { fileSize: 4 }]);
  });

  it('shows the previous page after deleting the last item of a page', () => {
    const files = signal([{ fileSize: 2 }, { fileSize: 4 }]);
    const page = mediaPage(files, signal(''));
    page.change({ pageIndex: 1, pageSize: 1 });
    expect(page.visible()).toEqual([{ fileSize: 4 }]);
    files.set([{ fileSize: 2 }]);
    expect(page.index()).toBe(0);
    expect(page.visible()).toEqual([{ fileSize: 2 }]);
  });
});
