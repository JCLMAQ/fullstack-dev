import { renderPage } from '../render-page';
import { Settings } from './settings';

it('affiche uniquement la configuration de l’émetteur', async () => {
  const { root } = await renderPage(
    Settings,
    'invoices',
    { invoices: [], documents: [] },
    ['billing.tax.manage'],
  );
  expect(root.querySelector('form')).toBeTruthy();
  expect(root.textContent).not.toContain('Factures et notes de crédit');
  expect(root.textContent).not.toContain('Validation fiscale');
});
