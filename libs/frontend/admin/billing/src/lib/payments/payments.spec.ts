import { renderPage } from '../render-page';
import { Payments } from './payments';

it('réserve le délai de grâce aux gestionnaires de paiements', async () => {
  const { fixture, root } = await renderPage(
    Payments,
    'invoices',
    {
      invoices: [],
      documents: [],
      payments: {
        mode: 'LOCAL',
        attempts: [],
        terms: [{ companyId: 'a', graceDays: 7 }],
      },
    },
    ['billing.invoice.read'],
  );
  expect(root.textContent).toContain('Actualiser les règlements');
  expect(root.textContent).not.toContain('Délai de grâce');
  expect(root.textContent).not.toContain('Factures et notes de crédit');
  fixture.componentInstance.catalog.set({
    permissions: ['billing.payment.manage'],
    prices: [],
  });
  fixture.detectChanges();
  expect(root.textContent).toContain('Délai de grâce');
});
