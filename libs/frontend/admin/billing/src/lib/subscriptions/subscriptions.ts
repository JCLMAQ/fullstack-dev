import { AdminBilling } from '../admin-billing/admin-billing';
import { BillingPage } from '../billing-page';
import { DatePipe } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { RouterLink } from '@angular/router';
import type { Contract } from '@fe/billing';
interface Subscription extends Contract {
  legalName: string;
  name: string;
  used: number;
}

@Component({
  selector: 'lib-admin-subscriptions',
  imports: [
    AdminBilling,
    DatePipe,
    MatButton,
    MatFormField,
    MatLabel,
    MatInput,
    MatExpansionModule,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './subscriptions.html',
  styleUrl: './subscriptions.scss',
})
export class Subscriptions extends BillingPage<Subscription[]> {
  constructor() {
    super('subscriptions');
  }
  readonly company = input<string>();
  readonly visibleSubscriptions = computed(() => {
    const id = this.company();
    const rows = this.data() ?? [];
    return id ? rows.filter((s) => s.companyId === id) : rows;
  });
  readonly labels: Record<string, string> = {
    ACTIVE: 'Actif',
    TRIAL: 'Essai',
    PAST_DUE: 'En retard',
    SUSPENDED: 'Suspendu',
    CANCELLED: 'Résilié',
    EXPIRED: 'Expiré',
  };
  policyPath(companyId: string) {
    return encodeURIComponent(companyId) + '/policy';
  }
}
