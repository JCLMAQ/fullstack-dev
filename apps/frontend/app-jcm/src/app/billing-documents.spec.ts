import { TestBed } from '@angular/core/testing';
import { BillingDocuments } from './billing-documents';

it('soumet un taux avec virgule et refuse une exonération sans justification', () => {
  const f = TestBed.createComponent(BillingDocuments);
  const p = {
    companyId: 'c',
    buyer: JSON.stringify({ name: 'Société' }),
    taxMode: null,
    rateBps: null,
    approvedAt: null,
    basis: null,
    revision: 1,
  };
  f.componentRef.setInput('ledger', {
    invoices: [],
    documents: [],
    profiles: [p],
  });
  f.componentRef.setInput('platform', true);
  f.componentRef.setInput('rights', ['billing.tax.manage']);
  const submitted: object[] = [];
  f.componentInstance.submitAction.subscribe((e) => submitted.push(e));
  f.detectChanges();
  const root = f.nativeElement as HTMLElement;
  const validate = root.querySelectorAll('details')[1];
  const rate = validate.querySelector<HTMLInputElement>('input')!;
  rate.value = '21,00';
  validate.querySelector('button')!.click();
  expect(submitted).toEqual([
    {
      path: 'c/tax',
      data: { revision: 1, taxMode: 'S', rateBps: 2100, basis: '' },
    },
  ]);
  f.componentInstance.approve(p, 'AE', '', '');
  expect(submitted.length).toBe(1);
  expect(f.componentInstance.error()).toBeTruthy();
});

it('réserve la gestion aux permissions explicites', () => {
  const f = TestBed.createComponent(BillingDocuments);
  f.componentRef.setInput('ledger', { invoices: [], documents: [] });
  f.componentRef.setInput('platform', false);
  f.componentRef.setInput('rights', ['invoice.read']);
  f.detectChanges();
  expect(f.nativeElement.querySelector('form')).toBeNull();
  expect(f.nativeElement.textContent).toContain('Aucune facture');
});

it('réserve le simulateur au payeur et propose le solde TVAC après avoir', () => {
  const f = TestBed.createComponent(BillingDocuments);
  const doc = {
    number: 'F1',
    invoiceId: 'i',
    originalNumber: null,
    netCents: 1000,
    taxCents: 210,
    grossCents: 1210,
    snapshot: JSON.stringify({ seller: {}, buyer: {}, rateBps: 2100 }),
  };
  f.componentRef.setInput('ledger', {
    invoices: [{ id: 'i', companyId: 'c', totalCents: 1000, line: '{}' }],
    documents: [
      doc,
      {
        ...doc,
        number: 'C1',
        originalNumber: 'F1',
        grossCents: 242,
        netCents: 200,
        taxCents: 42,
      },
    ],
    payments: { mode: 'LOCAL', attempts: [], terms: [] },
  });
  f.componentRef.setInput('platform', false);
  f.componentRef.setInput('rights', ['invoice.read']);
  const submitted: object[] = [];
  f.componentInstance.submitAction.subscribe((e) => submitted.push(e));
  f.detectChanges();
  const pay = () =>
    Array.from(
      (f.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes('Simuler un paiement'));
  expect(pay()).toBeUndefined();
  f.componentRef.setInput('rights', ['invoice.read', 'invoice.pay']);
  f.detectChanges();
  pay()!.click();
  expect(submitted).toEqual([
    { path: 'payments/i', data: { expectedCents: 968, scenario: 'SUCCESS' } },
  ]);
});
