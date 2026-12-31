import { renderPage } from '../render-page';
import { Invoices } from './invoices';

it('sépare les factures des règlements et des coordonnées de l’émetteur', async () => {
  const { root } = await renderPage(
    Invoices,
    'invoices',
    {
      invoices: [],
      documents: [],
      payments: { mode: 'LOCAL', attempts: [], terms: [] },
    },
    ['billing.tax.manage'],
  );
  expect(root.textContent).toContain('Factures et notes de crédit');
  expect(root.textContent).toContain('Validation fiscale');
  expect(root.textContent).not.toContain('Actualiser les règlements');
  expect(root.querySelector('form')).toBeNull();
});
