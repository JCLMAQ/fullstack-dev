import { invoiceRows, type Ledger } from './ledger';

describe('invoiceRows', () => {
  const invoice = { id: 'i', companyId: 'c', issuedAt: '2026-01-02', totalCents: 1000, line: '{}' };
  const doc = {
    number: '1',
    invoiceId: 'i',
    originalNumber: null,
    reason: null,
    issuedAt: invoice.issuedAt,
    dueAt: null,
    netCents: 1000,
    taxCents: 210,
    grossCents: 1210,
    snapshot: '{}',
  };
  const ledger: Ledger = { invoices: [invoice], documents: [doc] };

  it('only filters out disabled payments in the payments tab', () => {
    expect(invoiceRows(ledger, true)).toHaveLength(0);
    expect(invoiceRows(ledger, false)[0]).toMatchObject({ due: 1210, refundable: 0 });
  });

  it('subtracts credit notes and excludes pending refunds from paid amounts', () => {
    const payment = {
      id: 'p',
      invoiceId: 'i',
      provider: 'local',
      kind: 'PAY',
      amountCents: 1210,
      createdAt: invoice.issuedAt,
      status: 'SUCCEEDED',
    };
    const rows = invoiceRows(
      {
        ...ledger,
        documents: [doc, { ...doc, number: '2', originalNumber: '1', netCents: 500, taxCents: 105, grossCents: 605 }],
        payments: {
          mode: 'LOCAL',
          terms: [],
          attempts: [payment, { ...payment, id: 'r', kind: 'REFUND', amountCents: 605, status: 'PENDING' }],
        },
      },
      true,
    );
    expect(rows[0]).toMatchObject({ gross: 605, paid: 1210, due: 0, refundable: 605, remaining: 500, pending: true });
  });
});
