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
import {
  BillingDocuments,
  type Ledger,
} from '../billing-documents/billing-documents';
import { BillingOperations } from '../billing-operations';
import type { Price, Limits, Contract } from '../billing-models';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { firstValueFrom } from 'rxjs';

interface Pool {
  id: string;
  name: string;
  limit: number;
  assigned: number;
  delegated: number;
  available: number;
  active: boolean;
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
export class Billing extends BillingOperations {
  readonly view = signal<Overview | null>(null);
  readonly scopes = signal<
    { id: string; companyId: string; legalName: string; name: string }[]
  >([]);
  readonly companies = signal<{ id: string; legalName: string }[]>([]);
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
    super();
    this.loadCatalog();

    const route = inject(ActivatedRoute);
    route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('companyId');
      const site = params.get('structureId');
      this.url =
        this.base +
        (id
          ? '/companies/' +
            encodeURIComponent(id) +
            (site ? '/structures/' + encodeURIComponent(site) : '') +
            '/billing'
          : '/billing');
      this.view.set(null);
      this.preview.set(null);
      void this.run(() => this.load());
    });
  }
  protected async load() {
    const url = this.url;
    const data = await firstValueFrom(
      this.http
        .get<Overview | ReturnType<typeof this.companies>>(url)
        .pipe(takeUntilDestroyed(this.destroy)),
    );
    if (this.url !== url) return;
    this.preview.set(null);
    if (Array.isArray(data)) {
      this.companies.set(data);
      this.scopes.set(
        await firstValueFrom(
          this.http
            .get<ReturnType<typeof this.scopes>>(this.base + '/billing/scopes')
            .pipe(takeUntilDestroyed(this.destroy)),
        ),
      );
    } else {
      this.view.set(data);
      this.seats.set(data.subscription?.seats ?? 1);
      this.cycle.set(data.contract?.cycle ?? 'MONTH');
    }
  }
  accept() {
    this.save('accept', this.order);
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
  memberName(id: string) {
    return this.view()?.members.find((m) => m.id === id)?.email ?? id;
  }
  siteName(id: string) {
    const v = this.view();
    return v?.local?.id === id
      ? v.name
      : (v?.structures.find((s) => s.id === id)?.name ?? id);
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
}
