import { renderPage } from '../render-page';
import { Subscriptions } from './subscriptions';

it('explique comment souscrire quand la liste est vide', async () => {
  const { root } = await renderPage(Subscriptions, 'subscriptions', []);
  expect(root.textContent).toContain('Aucun abonnement enregistré');
  expect(root.textContent).toContain('Comparer les offres');
  expect(root.textContent).not.toContain('Tous les contrats');
});

it('distingue une entreprise sans contrat et permet de retirer le filtre', async () => {
  const { fixture, root } = await renderPage(Subscriptions, 'subscriptions', [
    { companyId: 'a', legalName: 'Alpha' },
  ]);
  fixture.componentRef.setInput('company', 'b');
  fixture.detectChanges();
  expect(root.textContent).toContain('Aucun abonnement pour cette entreprise');
  expect(root.textContent).not.toContain('Aucun abonnement enregistré');
  expect(
    root.querySelector('a[href="/platform/billing/subscriptions"]'),
  ).toBeTruthy();
  fixture.componentRef.setInput('company', undefined);
  fixture.detectChanges();
  expect(root.textContent).toContain('Alpha');
  expect(root.textContent).not.toContain('Aucun abonnement');
});

it('limite les contrats à l’entreprise demandée', async () => {
  const { fixture, root } = await renderPage(Subscriptions, 'subscriptions', [
    { companyId: 'a', legalName: 'Alpha' },
    { companyId: 'b', legalName: 'Beta' },
  ]);
  expect(root.textContent).toContain('Beta');
  fixture.componentRef.setInput('company', 'a');
  fixture.detectChanges();
  expect(root.textContent).toContain('Alpha');
  expect(root.textContent).not.toContain('Beta');
  expect(root.textContent).toContain('Tous les contrats');
});
