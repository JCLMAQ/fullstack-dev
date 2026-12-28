import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { jest } from '@jest/globals';
import { AppStore } from '@fe/stores';
import { layoutTestProviders } from '../../../layout-test-providers';
import { ThemeService } from './theme-service';
import { ThemeSync } from './theme-sync';

describe('ThemeSync', () => {
  const url = '/api/authentication/profile/theme';
  const user = signal<{ id: string } | undefined>(undefined);
  let http: HttpTestingController;
  let themes: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    user.set(undefined);
    TestBed.configureTestingModule({
      providers: [...layoutTestProviders, { provide: AppStore, useValue: { user } }],
    });
    http = TestBed.inject(HttpTestingController);
    themes = TestBed.inject(ThemeService);
    TestBed.inject(ThemeSync);
    TestBed.tick();
  });

  afterEach(() => {
    jest.useRealTimers();
    http.verify();
    localStorage.clear();
  });

  it('saves account changes and restores the guest and account independently', () => {
    themes.setColorTheme('green');
    TestBed.tick();
    http.expectNone(url);
    user.set({ id: 'alice' });
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({ theme: null });
    http.expectNone(url);
    themes.setColor('primary', '#112233');
    const write = http.expectOne({ method: 'PUT', url });
    const theme = write.request.body;
    expect(theme).toMatchObject({
      mode: 'system', color: 'easy', light: { primary: '#112233' }, dark: { baseId: 'blue' },
    });
    write.flush(null);
    TestBed.tick();
    expect(localStorage.getItem('theme.color')).toBe('green');
    expect(localStorage.getItem('theme.easy.light')).toBeNull();
    user.set(undefined);
    TestBed.tick();
    expect(themes.currentColorTheme().id).toBe('green');
    user.set({ id: 'alice' });
    TestBed.tick();
    http.expectOne(url).flush({ theme });
    expect(themes.palette().primary).toBe('#112233');
    http.expectNone(url);
  });

  it('cancels stale loads and pending edits when switching accounts', () => {
    jest.useFakeTimers();
    user.set({ id: 'alice' });
    TestBed.tick();
    const first = http.expectOne(url);
    user.set({ id: 'bob' });
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    http.expectOne(url).flush({ theme: null });
    themes.setLightDarkTheme('dark');
    http.expectOne({ method: 'PUT', url }).flush(null);
    themes.setColor('primary', '#123456');
    user.set({ id: 'alice' });
    TestBed.tick();
    http.expectOne({ method: 'GET', url }).flush({ theme: null });
    jest.advanceTimersByTime(500);
    expect(themes.palette().primary).toBe('#005faf');
    http.expectNone(url);
  });
});
