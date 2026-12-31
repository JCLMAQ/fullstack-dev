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
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressBar } from '@angular/material/progress-bar';
import { BillingDocuments, type Ledger } from './billing-documents';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';

interface Price {
  id: string;
  name: string;
  cycle: string;
  features: string;
  cents: number;
  publishedAt: string;
}
interface Limits {
  guestLimit: number;
  exemptLimit: number;
  maxFreeDays: number;
}
interface Pool {
  id: string;
  name: string;
  limit: number;
  assigned: number;
  delegated: number;
  available: number;
  active: boolean;
}
interface Contract extends Limits {
  companyId: string;
  status: string;
  seats: number;
  ends: string;
  nextSeats: number | null;
}
interface Line {
  tax?: { rateBps: number; taxCents: number; grossCents: number };
  plan: string;
  cycle: string;
  quantity: number;
  starts: string;
  ends: string;
  unitCents: number;
  numerator: number;
  denominator: number;
  action: string;
  seats: number;
  totalCents: number;
  expires: string;
}
interface Overview extends Ledger {
  companyId: string;
  membershipId: string;
  local?: Pool;
  central?: Pick<Pool, 'available' | 'delegated'>;
  structures: Pool[];
  policy?: Limits & { guests: number; exempt: number };
  delegations: {
    id: string;
    membershipId: string;
    structureId: string;
    scope: string;
  }[];
  name: string;
  permissions: string[];
  prices: Price[];
  contract?: Price;
  next?: Price;
  subscription: Contract | null;
  used: number;
  available: number;
  members: {
    id: string;
    email: string;
    status: string;
    license?: {
      category: string;
      assignedAt: string;
      expiresAt?: string;
      reason?: string;
      expired?: boolean;
      structureId?: string;
    };
  }[];

  history: {
    id: string;
    createdAt: string;
    action: string;
    actorId: string;
    request?: { structureId: string; seats: number };
  }[];
}
@Component({
  selector: 'lib-billing',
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
    MatCheckbox,
    MatProgressBar,
    RouterLink,
    DatePipe,
    BillingDocuments,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './billing.html',
  styleUrl: './billing.scss',
})
export class Billing {
  private http = inject(HttpClient);
  private prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private base = this.prefix ? '/' + this.prefix : '';
  private url = '';
  private destroy = inject(DestroyRef);
  private currency = new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
  });
  readonly view = signal<Overview | null>(null);
  readonly scopes = signal<
    { id: string; companyId: string; legalName: string; name: string }[]
  >([]);
  readonly companies = signal<{ id: string; legalName: string }[]>([]);
  readonly catalog = signal<{ permissions: string[]; prices: Price[] }>({
    permissions: [],
    prices: [],
  });
  readonly section = signal('');
  readonly prices = signal<Price[]>([]);
  readonly ledger = signal<Ledger | null>(null);
  readonly subscriptions = signal<
    (Contract & { legalName: string; name: string; used: number })[]
  >([]);
  readonly company = input<string>();
  readonly visibleSubscriptions = computed(() => {
    const id = this.company();
    return id ? this.subscriptions().filter(s => s.companyId === id) : this.subscriptions();
  });
  readonly message = signal('');
  readonly busy = signal(false);
  readonly managers = computed(() => {
    const view = this.view();
    return (
      view?.members.filter(
        (m) => m.status === 'ACTIVE' && m.id !== view.membershipId,
      ) ?? []
    );
  });
  readonly sites = computed(
    () => this.view()?.structures.filter((s) => s.active) ?? [],
  );
  readonly preview = signal<Line | null>(null);
  private order: object = {};
  readonly cycle = signal('MONTH');
  readonly seats = signal(1);
  readonly labels: Record<string, string> = {
    GUEST: 'Invité',
    EXEMPT: 'Exemption',
    PAID: 'Payante',
    convert: 'Conversion en licence payante',
    DELEGATE: 'Délégation',
    UNDELEGATE: 'Fin de délégation',
    QUOTA: 'Répartition',
    REQUEST: 'Demande de places',
    POLICY: 'Conditions des exemptions',
    PAY: 'Tentative de paiement',
    REFUND: 'Demande de remboursement',
    PAY_SUCCEEDED: 'Paiement confirmé',
    PAY_FAILED: 'Paiement refusé',
    PAY_EXPIRED: 'Session expirée',
    PAY_DECLINED: 'Tentative refusée',
    REFUND_SUCCEEDED: 'Remboursement confirmé',
    REFUND_FAILED: 'Remboursement refusé',
    STRIPE_EVENT: 'Vérification Stripe Test',
    GRACE: 'Délai de grâce',
    PAYMENT_LATE: 'Retard de paiement',
    PAYMENT_HOLD: 'Suspension pour impayé',
    PAYMENT_RESTORED: 'Restriction levée',
    PROFILE: 'Coordonnées de facturation',
    TAX: 'Régime TVA',
    issue: 'Émission de facture',
    credit: 'Note de crédit',
    TRIAL: 'Essai',
    START: 'Souscription',
    INCREASE: 'Ajout de places',
    SCHEDULE: 'Renouvellement programmé',
    ACTIVE: 'Actif',
    EXPIRED: 'Expiré',
    RENEWAL_BLOCKED: 'Renouvellement bloqué',
    RENEW: 'Renouvellement',
    CANCEL_RENEWAL: 'Renouvellement annulé',
    EXPIRE: 'Expiration',
    assign: 'Attribution',
    revoke: 'Retrait',
    PAST_DUE: 'En retard',
    SUSPENDED: 'Suspendu',
    CANCELLED: 'Résilié',
  };
  constructor() {
    this.loadCatalog();

    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = params.get('companyId');
        const site = params.get('structureId');
        const section = params.get('section') ?? '';
        this.section.set(section);
        this.ledger.set(null);
        this.prices.set([]);
        this.subscriptions.set([]);
        this.url =
          this.base +
          (id
            ? '/companies/' +
              encodeURIComponent(id) +
              (site ? '/structures/' + encodeURIComponent(site) : '') +
              '/billing'
            : section
              ? '/platform/billing/' + encodeURIComponent(section)
              : '/billing');
        this.view.set(null);
        this.preview.set(null);
        void this.run(() => this.load());
      });
  }
  private loadCatalog() {
    this.http
      .get<{ permissions: string[]; prices: Price[] }>(
        this.base + '/billing/catalog',
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (catalog) => this.catalog.set(catalog),
        error: () => this.message.set('Catalogue indisponible.'),
      });
  }
  isCurrent(id: string) {
    return this.catalog().prices.some((price) => price.id === id);
  }
  money(cents: number) {
    return this.currency.format(cents / 100);
  }
  period(cycle: string) {
    return cycle === 'YEAR' ? 'an' : 'mois';
  }
  downloadXml(number: string) {
    void this.run(async () => {
      const { xml } = await firstValueFrom(
        this.http.get<{ xml: string }>(
          this.url + '/documents/' + encodeURIComponent(number),
        ),
      );
      const url = URL.createObjectURL(
        new Blob([xml], { type: 'application/xml' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = number + '.xml';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  private async load() {
    const url = this.url;
    const data = await firstValueFrom(
      this.http.get<Overview>(url).pipe(takeUntilDestroyed(this.destroy)),
    );
    if (this.url !== url) return;
    if (this.section() === 'invoices') {
      this.ledger.set(data);
      return;
    }
    if (Array.isArray(data)) {
      switch (this.section()) {
        case 'plans':
          this.prices.set(
            data.sort((a: Price, b: Price) =>
              b.publishedAt.localeCompare(a.publishedAt),
            ),
          );
          break;
        case 'subscriptions':
          this.subscriptions.set(data);
          break;
        default:
          this.companies.set(data);
          this.scopes.set(
            await firstValueFrom(
              this.http.get<ReturnType<typeof this.scopes>>(
                this.base + '/billing/scopes',
              ),
            ),
          );
      }
    } else {
      this.view.set(data);
      this.seats.set(data.subscription?.seats ?? 1);
      this.cycle.set(data.contract?.cycle ?? 'MONTH');
      this.ledger.set(data);
    }
  }
  private async run(task: () => Promise<void>) {
    this.message.set('');
    this.busy.set(true);
    try {
      await task();
    } catch (e) {
      this.message.set(
        e instanceof HttpErrorResponse
          ? e.status === 403
            ? 'Accès non autorisé.'
            : (e.error?.message ?? 'Service indisponible.')
          : 'Opération interrompue.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  simulate(priceId: string, trial = false) {
    this.preview.set(null);
    const order = { priceId, seats: this.seats(), trial };
    void this.run(async () => {
      const line = await firstValueFrom(
        this.http.post<Line>(this.url + '/quote', order),
      );
      this.order = {
        ...order,
        preview: JSON.stringify(line),
        requestId: crypto.randomUUID(),
      };
      this.preview.set(line);
    });
  }
  reloadPayments() {
    void this.run(() => this.load());
  }
  save(command: string, data: object = this.order) {
    if (this.busy()) return;
    const url = this.url;
    void this.run(async () => {
      const response = await firstValueFrom(
        this.http.post<{ url?: string; status?: string } | null>(
          url + (command ? '/' + command : ''),
          data,
        ),
      );
      if (this.url !== url) return;
      if (command.startsWith('payments/') && response?.url) {
        const checkout = new URL(response.url);
        if (checkout.origin !== 'https://checkout.stripe.com')
          throw new Error();
        window.location.assign(checkout.href);
        return;
      }
      this.preview.set(null);
      await this.load();
      if (!command) this.loadCatalog();
      const statuses: Record<string, string> = {
        SUCCEEDED: 'Opération de test confirmée.',
        FAILED: 'Opération de test refusée.',
        PENDING: 'Vérification du paiement en cours.',
        EXPIRED: 'Session expirée.',
      };
      this.message.set(
        statuses[response?.status ?? ''] ?? 'Modification enregistrée.',
      );
    });
  }
  memberName(id: string) {
    return this.view()?.members.find((m) => m.id === id)?.email ?? id;
  }
  siteName(id: string) {
    const v = this.view();
    return v?.local?.id === id
      ? v.name
      : (v?.structures.find((s) => s.id === id)?.name ?? id);
  }
  command(action: string, data: object) {
    this.save(action, { ...data, requestId: crypto.randomUUID() });
  }
  cancelRenewal() {
    this.save('cancel-renewal', { requestId: crypto.randomUUID() });
  }
  license(id: string, active: boolean) {
    this.save(active ? 'revoke' : 'assign', {
      membershipId: id,
      requestId: crypto.randomUUID(),
    });
  }
  publish(priceId: string, value: string) {
    if (!/^\d+([.,]\d{1,2})?$/.test(value)) {
      this.message.set(
        'Indiquez un montant en euros avec deux décimales au maximum.',
      );
      return;
    }
    const [whole, fraction = ''] = value.split(/[.,]/);
    this.save('', {
      priceId,
      cents: Number(whole + fraction.padEnd(2, '0')),
      requestId: crypto.randomUUID(),
    });
  }
}
