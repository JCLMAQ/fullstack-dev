import { TestBed } from '@angular/core/testing';
import { jest } from '@jest/globals';
import { ToastService } from './toast-container-service';

describe('ToastService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('adds a toast and removes it after three seconds', () => {
    const service = TestBed.inject(ToastService);

    service.show('Saved', 'success');
    expect(service.toasts()).toEqual([
      { id: expect.any(Number), message: 'Saved', type: 'success' },
    ]);

    jest.advanceTimersByTime(2999);
    expect(service.toasts()).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(service.toasts()).toEqual([]);
  });
});
