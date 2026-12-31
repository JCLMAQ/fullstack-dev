import { renderPage } from '../render-page';
import { Plans } from './plans';

it('publie le tarif courant en centimes et actualise le catalogue', async () => {
  const prices = [
    {
      id: 'p',
      name: 'Pro',
      cents: 1500,
      cycle: 'YEAR',
      publishedAt: '2026-01-01',
    },
  ];
  const { fixture, http, url, root } = await renderPage(
    Plans,
    'plans',
    prices,
    ['billing.catalog.publish'],
  );
  expect(root.textContent).toContain('Publier');
  fixture.componentInstance.publish('p', '12,34');
  const post = http.expectOne({ method: 'POST', url });
  expect(post.request.body).toMatchObject({ priceId: 'p', cents: 1234 });
  post.flush({});
  await Promise.resolve();
  http.expectOne(url).flush(prices);
  await fixture.whenStable();
  http.expectOne('/api/billing/catalog').flush({ permissions: [], prices: [] });
  http.verify();
});
