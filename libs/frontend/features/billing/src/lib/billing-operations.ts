import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';
import type { Price } from './billing-models';

export abstract class BillingOperations {
  protected readonly http = inject(HttpClient);
  private prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  protected readonly base = this.prefix ? '/' + this.prefix : '';
  protected url = '';
  protected readonly destroy = inject(DestroyRef);
  private currency = new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
  });
  readonly catalog = signal<{ permissions: string[]; prices: Price[] }>({
    permissions: [],
    prices: [],
  });
  readonly message = signal('');
  readonly busy = signal(false);
  protected loadCatalog() {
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
  protected async run(task: () => Promise<void>) {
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
  reloadPayments() {
    void this.run(() => this.load());
  }
  save(command: string, data: object) {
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
  command(action: string, data: object) {
    this.save(action, { ...data, requestId: crypto.randomUUID() });
  }

  protected abstract load(): Promise<void>;
}
