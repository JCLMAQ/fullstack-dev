import { AdminBilling } from '../admin-billing/admin-billing';
import { BillingPage } from '../billing-page';
import { DatePipe } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import type { Price } from '@fe/billing';

@Component({
  selector: 'lib-admin-plans',
  imports: [
    AdminBilling,
    DatePipe,
    MatButton,
    MatFormField,
    MatLabel,
    MatInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plans.html',
  styleUrl: './plans.scss',
})
export class Plans extends BillingPage<Price[]> {
  constructor() {
    super('plans');
  }
  readonly prices = computed(() =>
    [...(this.data() ?? [])].sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt),
    ),
  );
  isCurrent(id: string) {
    return this.catalog().prices.some((price) => price.id === id);
  }
  publish(priceId: string, value: string) {
    if (!/^\d+([.,]\d{1,2})?$/.test(value)) {
      this.message.set(
        'Indiquez un montant en euros avec deux décimales au maximum.',
      );
      return;
    }
    const [whole, fraction = ''] = value.split(/[.,]/);
    this.command('', {
      priceId,
      cents: Number(whole + fraction.padEnd(2, '0')),
    });
  }
}
