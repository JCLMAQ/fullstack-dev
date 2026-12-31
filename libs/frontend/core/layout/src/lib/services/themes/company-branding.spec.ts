import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppStore } from '@fe/stores';
import { layoutTestProviders } from '../../../layout-test-providers';
import { CompanyBranding } from './company-branding';
import { ThemeService } from './theme-service';

describe('CompanyBranding', () => {
  it('isolates companies, cancels stale reads and restores personal colors', () => {
    const user = signal<{ id: string } | null>({ id: 'u' });
    TestBed.configureTestingModule({
      providers: [
        ...layoutTestProviders,
        { provide: AppStore, useValue: { user } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const themes = TestBed.inject(ThemeService);
    const brand = TestBed.inject(CompanyBranding);
    themes.restorePreferences(true);
    themes.setColorTheme('green');
    TestBed.tick();
    http.expectOne('/api/companies/mine').flush([
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ]);
    brand.selected.set('a');
    TestBed.tick();
    const stale = http.expectOne('/api/companies/a/branding');
    brand.selected.set('b');
    TestBed.tick();
    expect(stale.cancelled).toBe(true);
    http
      .expectOne('/api/companies/b/branding')
      .flush({ theme: themes.colorsFor('red'), logo: 'b', canEdit: true });
    TestBed.tick();
    expect(document.body.classList.contains('red-theme')).toBe(true);
    expect(themes.currentColorTheme().id).toBe('green');
    brand.personal.set(true);
    TestBed.tick();
    expect(document.body.classList.contains('green-theme')).toBe(true);
    brand.personal.set(false);
    TestBed.tick();
    user.set(null);
    TestBed.tick();
    expect(brand.appearance()).toBeNull();
    expect(document.body.classList.contains('green-theme')).toBe(true);
    http.verify();
  });
});
