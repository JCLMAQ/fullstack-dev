import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { of } from 'rxjs';
import { Billing } from './billing';

async function render(local: boolean) {
  TestBed.configureTestingModule({
    imports: [Billing],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(
            convertToParamMap(
              local ? { companyId: 'c', structureId: 's' } : { companyId: 'c' },
            ),
          ),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Billing);
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/billing/catalog').flush({ permissions: [], prices: [] });
  const url = '/api/companies/c' + (local ? '/structures/s' : '') + '/billing';
  http.expectOne(url).flush({
    name: 'Bruxelles',
    permissions: [
      'license.read',
      'license.assign',
      'license.request',
      'license.exempt',
    ],
    local: local ? { id: 's', limit: 1, delegated: 0 } : null,
    available: 0,
    used: 1,
    policy: local
      ? null
      : { guestLimit: 1, exemptLimit: 0, guests: 0, exempt: 0, maxFreeDays: 7 },
    prices: [],
    structures: [],
    invoices: [],
    history: [],
    members: [{ id: 'm', status: 'ACTIVE', email: 'm@example.test' }],
  });
  await fixture.whenStable();
  fixture.detectChanges();
  http.verify();
  return {
    root: fixture.nativeElement as HTMLElement,
    loader: TestbedHarnessEnvironment.loader(fixture),
  };
}

it('affiche la demande locale sans commande de contrat ni exemption', async () => {
  const { root } = await render(true);
  expect(root.textContent).toContain('Envoyer une demande');
  expect(root.textContent).not.toContain('Comparer les offres');
  expect(root.textContent).not.toContain('Accès gratuit');
  expect(root.querySelector<HTMLButtonElement>('.row button')?.disabled).toBe(
    true,
  );
});
it('propose seulement les catégories activées même quand le quota payant est épuisé', async () => {
  const { loader } = await render(false);
  const panel = await loader.getHarness(
    MatExpansionPanelHarness.with({ title: 'Accès gratuit' }),
  );
  await panel.expand();
  const category = await panel.getHarness(MatSelectHarness);
  expect(await category.getValueText()).toBe('Invité');
  await category.open();
  const options = await category.getOptions();
  expect(await Promise.all(options.map((option) => option.getText()))).toEqual([
    'Invité',
  ]);
  await category.close();
});
