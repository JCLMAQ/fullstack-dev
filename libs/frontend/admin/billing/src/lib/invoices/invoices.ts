import { AdminBilling } from '../admin-billing/admin-billing';
import { BillingPage } from '../billing-page';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BillingDocuments, type Ledger } from '@fe/billing';

@Component({
  selector: 'lib-admin-invoices',
  imports: [AdminBilling, BillingDocuments],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './invoices.html',
  styleUrl: './invoices.scss',
})
export class Invoices extends BillingPage<Ledger> {
  constructor() {
    super('invoices');
  }
}
