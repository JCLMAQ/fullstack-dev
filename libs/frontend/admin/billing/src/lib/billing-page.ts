import { signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BillingOperations } from '@fe/billing';
import { firstValueFrom } from 'rxjs';

export abstract class BillingPage<T> extends BillingOperations {
  readonly data = signal<T | null>(null);
  protected constructor(endpoint: 'plans' | 'subscriptions' | 'invoices') {
    super();
    this.url = this.base + '/platform/billing/' + endpoint;
    if (endpoint !== 'subscriptions') this.loadCatalog();
    void this.run(() => this.load());
  }
  protected async load() {
    const result = await firstValueFrom(
      this.http.get<T>(this.url).pipe(takeUntilDestroyed(this.destroy)),
    );
    this.data.set(result);
  }
}
