export interface Party {
  name: string;
  street: string;
  city: string;
  country: string;
  postal: string;
  email: string;
  vat: string;
  scheme: string;
  endpoint: string;
  reference: string;
}
export interface Profile {
  companyId: string;
  buyer: string;
  revision: number;
  approvedAt: string | null;
  taxMode: string | null;
  rateBps: number | null;
  basis: string | null;
}
export interface Invoice {
  id: string;
  companyId: string;
  issuedAt: string;
  totalCents: number;
  line: string;
}
interface FiscalDocument {
  number: string;
  invoiceId: string;
  originalNumber: string | null;
  reason: string | null;
  issuedAt: string;
  dueAt: string | null;
  netCents: number;
  taxCents: number;
  grossCents: number;
  snapshot: string;
}
interface Attempt {
  id: string;
  invoiceId: string;
  provider: string;
  kind: string;
  amountCents: number;
  createdAt: string;
  status: string;
}
export interface Ledger {
  payments?: {
    mode: 'OFF' | 'LOCAL' | 'STRIPE_TEST';
    attempts: Attempt[];
    terms: {
      companyId: string;
      status: string;
      graceDays: number | null;
      collectionHold: boolean;
      graceUntil: string | null;
    }[];
  };
  invoices: Invoice[];
  documents: FiscalDocument[];
  profiles?: Profile[];
  profile?: Profile | null;
  issuer?: { seller: string; paymentDays: number; revision: number } | null;
}

export function invoiceRows(ledger: Ledger, paymentsOnly: boolean) {
  return ledger.invoices
    .map((i) => {
      const docs = ledger.documents.filter((d) => d.invoiceId === i.id);
      const attempts = ledger.payments?.attempts.filter((a) => a.invoiceId === i.id) ?? [];
      const pending = attempts.some((a) => a.status === 'PENDING');
      const gross = docs.reduce((sum, d) => sum + (d.originalNumber ? -d.grossCents : d.grossCents), 0);
      const paid = attempts.reduce(
        (sum, a) => sum + (a.status === 'SUCCEEDED' ? (a.kind === 'PAY' ? a.amountCents : -a.amountCents) : 0),
        0,
      );
      const original = docs.find((d) => !d.originalNumber);
      const profile = ledger.profiles?.find((p) => p.companyId === i.companyId);
      const remaining = i.totalCents - docs.reduce((n, d) => n + (d.originalNumber ? d.netCents : 0), 0);
      return {
        i,
        attempts,
        pending,
        gross,
        paid,
        due: Math.max(gross - paid, 0),
        refundable: Math.max(paid - gross, 0),
        line: JSON.parse(i.line),
        profile,
        remaining,
        original,
        docs: docs.map((doc) => ({
          ...doc,
          details: JSON.parse(doc.snapshot),
        })),
      };
    })
    .filter((row) => !paymentsOnly || (row.original && ledger.payments && ledger.payments.mode !== 'OFF'))
    .sort((a, b) => b.i.issuedAt.localeCompare(a.i.issuedAt));
}

export const partyFields = [
  ['name', 'Raison sociale'],
  ['street', 'Rue et numéro'],
  ['postal', 'Code postal'],
  ['city', 'Localité'],
  ['country', 'Pays (code ISO)'],
  ['vat', 'Numéro de TVA'],
  ['email', 'E-mail de facturation'],
  ['reference', 'Référence acheteur'],
  ['scheme', 'Code Peppol hors Belgique'],
  ['endpoint', 'Identifiant Peppol hors Belgique'],
] as const;
