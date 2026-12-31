import { AdminBilling } from '../admin-billing/admin-billing';
import { BillingPage } from '../billing-page';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BillingDocuments, type Ledger } from '@fe/billing';

@Component({
  selector: 'lib-admin-payments',
  imports: [AdminBilling, BillingDocuments],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payments.html',
  styleUrl: './payments.scss',
})
export class Payments extends BillingPage<Ledger> {
  constructor() {
    super('invoices');
  }
}
