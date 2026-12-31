import { renderPage } from '../render-page';
import { Subscriptions } from './subscriptions';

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
