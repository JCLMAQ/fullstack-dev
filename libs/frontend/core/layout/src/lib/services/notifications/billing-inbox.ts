import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { AppStore } from '@fe/stores';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import {
  EMPTY,
  Subject,
  catchError,
  distinctUntilChanged,
  merge,
  switchMap,
  timer,
} from 'rxjs';

export interface Notice {
  id: string;
  company: string;
  message: string;
  createdAt: string;
  readAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class BillingInbox {
  private readonly http = inject(HttpClient);
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private readonly url =
    (this.prefix ? '/' + this.prefix : '') + '/billing/notifications';
  private readonly user = inject(AppStore).user;
  private readonly identity = computed(() => this.user()?.id);
  private readonly refresh = new Subject<void>();
  readonly items = signal<Notice[]>([]);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly unread = computed(
    () => this.items().filter((item) => !item.readAt).length,
  );

  constructor() {
    toObservable(this.identity)
      .pipe(
        distinctUntilChanged(),
        switchMap((id) => {
          this.items.set([]);
          this.error.set('');
          this.loading.set(!!id);
          if (!id) return EMPTY;
          return merge(timer(0, 60000), this.refresh).pipe(
            switchMap(() =>
              this.http.get<Notice[]>(this.url).pipe(
                catchError(() => {
                  this.items.set([]);
                  this.error.set('Impossible de charger les notifications.');
                  this.loading.set(false);
                  return EMPTY;
                }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((items) => {
        this.items.set(items);
        this.loading.set(false);
        this.error.set('');
      });
  }
  reload() {
    this.refresh.next();
  }
  read(id: string) {
    const account = this.identity();
    this.http
      .post(this.url + '/' + encodeURIComponent(id) + '/read', {})
      .subscribe({
        next: () => {
          if (this.identity() === account) this.reload();
        },
        error: () => {
          if (this.identity() === account)
            this.error.set(
              'Impossible de marquer cette notification comme lue.',
            );
        },
      });
  }
}
