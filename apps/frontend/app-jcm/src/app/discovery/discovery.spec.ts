import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppStore } from '@fe/stores';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { Discovery } from './discovery';
import { Simulation } from './simulation';

describe('Discovery', () => {
  beforeEach(() => sessionStorage.clear());
  it('isolates personal scenarios and resets only the current account', () => {
    const a = new Simulation('a');
    a.resize(1);
    expect(new Simulation('a').data().seats).toBe(6);
    const b = new Simulation('b');
    expect(b.data().seats).toBe(5);
    b.report('Test');
    a.reset();
    expect(new Simulation('a').data().seats).toBe(5);
    expect(new Simulation('b').data().reports[0]).toContain('Test');
  });
  it('limits actions and sites to the simulated profile', () => {
    const s = new Simulation('a');
    s.profile.set('WORKER');
    s.resize(1);
    s.issue('Luc Petit');
    s.validate(s.risks()[0]);
    expect(s.data().seats).toBe(5);
    expect(s.workers()).toHaveLength(1);
    expect(s.data().workers[1].issued).toBe(false);
    expect(s.risks()[0].validated).toBe(false);
    s.profile.set('SITE_MANAGER');
    s.addRisk('Chute', 'Baliser');
    expect(s.risks()[0].title).toBe('Chute');
    s.issue('Luc Petit');
    expect(s.workers()[1].issued).toBe(true);
    s.profile.set('PREVENTION_ADVISOR');
    s.validate(s.risks()[0]);
    expect(s.risks()[0].validated).toBe(true);
    s.profile.set('AUDITOR');
    expect(s.risks().map((r) => r.site)).toEqual(['Namur']);
  });
  it('opens the demo without posting to a company endpoint', async () => {
    TestBed.configureTestingModule({
      imports: [Discovery],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppStore, useValue: {} },
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    const fixture = TestBed.createComponent(Discovery);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/discovery').flush({ userId: 'a', companies: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Créer mon entreprise');
    root.querySelector<HTMLButtonElement>('.feature button')?.click();
    fixture.detectChanges();
    expect(root.textContent).toContain('Ateliers de la Meuse');
    http.verify();
  });
});
