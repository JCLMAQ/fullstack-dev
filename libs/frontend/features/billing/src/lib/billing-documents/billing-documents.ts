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

import { invoiceRows, partyFields, type Party, type Ledger, type Invoice, type Profile } from './ledger';
export type { Ledger } from './ledger';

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
  readonly rows = computed(() => invoiceRows(this.ledger(), this.mode() === 'payments'));
  readonly fields = partyFields;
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
