import { AdminBilling } from '../admin-billing/admin-billing';
import { BillingPage } from '../billing-page';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BillingDocuments, type Ledger } from '@fe/billing';

@Component({
  selector: 'lib-admin-settings',
  imports: [AdminBilling, BillingDocuments],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings extends BillingPage<Ledger> {
  constructor() {
    super('invoices');
  }
}
