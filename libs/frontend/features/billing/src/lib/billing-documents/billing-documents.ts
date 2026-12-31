import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import {
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from '@angular/material/expansion';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';

interface Party {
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
interface Profile {
  companyId: string;
  buyer: string;
  revision: number;
  approvedAt: string | null;
  taxMode: string | null;
  rateBps: number | null;
  basis: string | null;
}
interface Invoice {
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
@Component({
  selector: 'lib-billing-documents',
  imports: [
    MatButton,
    MatCard,
    MatCardContent,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    DatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './billing-documents.html',
  styleUrl: './billing-documents.scss',
})
export class BillingDocuments {
  readonly ledger = input.required<Ledger>();
  readonly mode = input.required<
    'company' | 'invoices' | 'payments' | 'settings'
  >();
  readonly platform = computed(() => this.mode() !== 'company');
  readonly showPayments = computed(
    () => this.mode() === 'company' || this.mode() === 'payments',
  );
  readonly showInvoices = computed(
    () => this.mode() === 'company' || this.mode() === 'invoices',
  );
  readonly rights = input.required<string[]>();

  readonly busy = input(false);
  readonly submitAction = output<{ path: string; data: object }>();
  readonly refresh = output<void>();
  readonly statuses: Record<string, string> = {
    PENDING: 'En attente',
    SUCCEEDED: 'Confirmé',
    FAILED: 'Refusé',
    EXPIRED: 'Expiré',
  };
  readonly download = output<string>();
  readonly error = signal('');
  private readonly format = new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
  });
  readonly party = computed(() =>
    this.decode(
      this.platform()
        ? this.ledger().issuer?.seller
        : this.ledger().profile?.buyer,
    ),
  );
  readonly canEdit = computed(() =>
    this.rights().includes(
      this.platform() ? 'billing.tax.manage' : 'invoice.profile',
    ),
  );
  readonly rows = computed(() => {
    const ledger = this.ledger();
    return ledger.invoices
      .map((i) => {
        const docs = ledger.documents.filter((d) => d.invoiceId === i.id);
        const attempts =
          ledger.payments?.attempts.filter((a) => a.invoiceId === i.id) ?? [];
        const pending = attempts.some((a) => a.status === 'PENDING');
        const gross = docs.reduce(
          (sum, d) => sum + (d.originalNumber ? -d.grossCents : d.grossCents),
          0,
        );
        const paid = attempts.reduce(
          (sum, a) =>
            sum +
            (a.status === 'SUCCEEDED'
              ? a.kind === 'PAY'
                ? a.amountCents
                : -a.amountCents
              : 0),
          0,
        );
        const original = docs.find((d) => !d.originalNumber);
        const profile = ledger.profiles?.find(
          (p) => p.companyId === i.companyId,
        );
        const remaining =
          i.totalCents -
          docs.reduce((n, d) => n + (d.originalNumber ? d.netCents : 0), 0);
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
      .filter(
        (row) =>
          this.mode() !== 'payments' ||
          (row.original && ledger.payments && ledger.payments.mode !== 'OFF'),
      )
      .sort((a, b) => b.i.issuedAt.localeCompare(a.i.issuedAt));
  });
  readonly fields = [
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
  decode(value?: string): Party {
    return value ? JSON.parse(value) : ({ country: 'BE' } as Party);
  }
  money(n: number) {
    return this.format.format(n / 100);
  }
  private hundredths(value: string) {
    if (!/^\d+([.,]\d{1,2})?$/.test(value.trim())) return null;
    const [whole, fraction = ''] = value.trim().split(/[.,]/);
    return Number(whole + fraction.padEnd(2, '0'));
  }
  private send(path: string, data: object) {
    this.error.set('');
    this.submitAction.emit({ path, data });
  }
  companyName(id: string) {
    const p =
      this.ledger().profiles?.find((profile) => profile.companyId === id) ??
      this.ledger().profile;
    return p
      ? this.decode(p.buyer).name
      : (this.rows().find((row) => row.i.companyId === id)?.line.legalName ??
          id);
  }
  grace(id: string, graceDays: number | null) {
    this.send(encodeURIComponent(id) + '/payment-policy', { graceDays });
  }
  pay(i: Invoice, expectedCents: number, scenario?: string) {
    this.send('payments/' + encodeURIComponent(i.id), {
      expectedCents,
      scenario,
    });
  }
  resume(i: Invoice) {
    this.send('payments/' + encodeURIComponent(i.id) + '/resume', {});
  }
  refund(i: Invoice, expectedCents: number, value: string) {
    const amountCents = this.hundredths(value);
    if (!amountCents || amountCents > expectedCents)
      return this.error.set(
        'Montant supérieur au solde remboursable ou invalide.',
      );
    this.send(
      encodeURIComponent(i.companyId) + '/refunds/' + encodeURIComponent(i.id),
      {
        expectedCents,
        amountCents,
        scenario:
          this.ledger().payments?.mode === 'LOCAL' ? 'SUCCESS' : undefined,
      },
    );
  }
  saveParty(form: HTMLFormElement) {
    const data = new FormData(form);
    const party = Object.fromEntries(
      this.fields.map(([key]) => [key, data.get(key) ?? '']),
    );
    if (this.platform())
      this.send('issuer', {
        party,
        revision: this.ledger().issuer?.revision ?? 0,
        paymentDays: Number(data.get('days')),
      });
    else
      this.send('profile', {
        party,
        revision: this.ledger().profile?.revision ?? 0,
      });
  }
  approve(p: Profile, mode: string, rate: string, basis: string) {
    const rateBps = mode === 'S' ? this.hundredths(rate) : 0;
    if (
      rateBps === null ||
      (mode === 'S' && !rateBps) ||
      rateBps > 10000 ||
      (mode !== 'S' && !basis.trim())
    )
      return this.error.set('Vérifiez le taux ou la justification.');
    this.send(encodeURIComponent(p.companyId) + '/tax', {
      revision: p.revision,
      taxMode: mode,
      rateBps,
      basis,
    });
  }
  issue(i: Invoice, p: Profile) {
    this.send(encodeURIComponent(i.companyId) + '/issue', {
      invoiceId: i.id,
      revision: p.revision,
      issuerRevision: this.ledger().issuer?.revision,
    });
  }
  credit(i: Invoice, value: string, reason: string, remaining: number) {
    const netCents = this.hundredths(value);
    if (!netCents || netCents > remaining || !reason.trim())
      return this.error.set(
        'Saisissez un montant positif dans la limite du solde et un motif.',
      );
    this.send(encodeURIComponent(i.companyId) + '/credit', {
      invoiceId: i.id,
      netCents,
      expectedBalance: remaining,
      reason,
    });
  }
}
