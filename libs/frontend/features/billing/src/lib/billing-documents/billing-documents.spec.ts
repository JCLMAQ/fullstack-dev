import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { TestBed } from '@angular/core/testing';
import { BillingDocuments } from './billing-documents';

it('soumet un taux avec virgule et refuse une exonération sans justification', async () => {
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
  f.componentRef.setInput('mode', 'invoices');
  f.componentRef.setInput('rights', ['billing.tax.manage']);
  const submitted: object[] = [];
  f.componentInstance.submitAction.subscribe((e) => submitted.push(e));
  f.detectChanges();
  const loader = TestbedHarnessEnvironment.loader(f);
  const panel = await loader.getHarness(
    MatExpansionPanelHarness.with({ title: /Société/ }),
  );
  await panel.expand();
  const rate = await panel.getHarness(MatInputHarness);
  const submit = await panel.getHarness(
    MatButtonHarness.with({ text: 'Valider le régime TVA' }),
  );
  await rate.setValue('21,00');
  await submit.click();
  expect(submitted).toEqual([
    {
      path: 'c/tax',
      data: { revision: 1, taxMode: 'S', rateBps: 2100, basis: '' },
    },
  ]);
  const mode = await panel.getHarness(MatSelectHarness);
  await mode.clickOptions({ text: 'Autoliquidation' });
  expect(await rate.isDisabled()).toBe(true);
  await submit.click();
  expect(submitted.length).toBe(1);
  expect(f.componentInstance.error()).toBeTruthy();
});

it('réserve la gestion aux permissions explicites', () => {
  const f = TestBed.createComponent(BillingDocuments);
  f.componentRef.setInput('ledger', { invoices: [], documents: [] });
  f.componentRef.setInput('mode', 'company');
  f.componentRef.setInput('rights', ['invoice.read']);
  f.detectChanges();
  expect(f.nativeElement.querySelector('form')).toBeNull();
  expect(f.nativeElement.textContent).toContain('Aucune facture');
});

it('réserve le simulateur au payeur et propose le solde TVAC après avoir', async () => {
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
  f.componentRef.setInput('mode', 'company');
  f.componentRef.setInput('rights', ['invoice.read']);
  const submitted: object[] = [];
  f.componentInstance.submitAction.subscribe((e) => submitted.push(e));
  f.detectChanges();
  const loader = TestbedHarnessEnvironment.loader(f);
  const invoice = await loader.getHarness(
    MatExpansionPanelHarness.with({ title: /F1/ }),
  );
  await invoice.expand();
  const pay = MatButtonHarness.with({ text: 'Simuler un paiement accepté' });
  expect(await invoice.hasHarness(pay)).toBe(false);
  f.componentRef.setInput('rights', ['invoice.read', 'invoice.pay']);
  f.detectChanges();
  await (await invoice.getHarness(pay)).click();
  expect(submitted).toEqual([
    { path: 'payments/i', data: { expectedCents: 968, scenario: 'SUCCESS' } },
  ]);
});

it('réserve le remboursement au gestionnaire sur la page Paiements', async () => {
  const f = TestBed.createComponent(BillingDocuments);
  f.componentRef.setInput('ledger', {
    invoices: [{ id: 'i', companyId: 'c', totalCents: 1000, line: '{}' }],
    documents: [
      {
        number: 'F1',
        invoiceId: 'i',
        netCents: 1000,
        grossCents: 1210,
        snapshot: JSON.stringify({ seller: {}, buyer: {}, rateBps: 2100 }),
      },
    ],
    payments: {
      mode: 'LOCAL',
      terms: [],
      attempts: [
        {
          id: 'a',
          invoiceId: 'i',
          kind: 'PAY',
          status: 'SUCCEEDED',
          amountCents: 1500,
        },
      ],
    },
  });
  f.componentRef.setInput('mode', 'invoices');
  f.componentRef.setInput('rights', ['billing.payment.refund']);
  const submitted: object[] = [];
  f.componentInstance.submitAction.subscribe((e) => submitted.push(e));
  f.detectChanges();
  const loader = TestbedHarnessEnvironment.loader(f);
  const panel = await loader.getHarness(
    MatExpansionPanelHarness.with({ title: /F1/ }),
  );
  await panel.expand();
  const refund = MatButtonHarness.with({ text: 'Simuler le remboursement' });
  expect(await loader.hasHarness(refund)).toBe(false);
  f.componentRef.setInput('mode', 'payments');
  f.componentRef.setInput('rights', []);
  f.detectChanges();
  expect(await loader.hasHarness(refund)).toBe(false);
  f.componentRef.setInput('rights', ['billing.payment.refund']);
  f.detectChanges();
  await (await loader.getHarness(refund)).click();
  expect(submitted).toEqual([
    {
      path: 'c/refunds/i',
      data: { expectedCents: 290, amountCents: 290, scenario: 'SUCCESS' },
    },
  ]);
});
