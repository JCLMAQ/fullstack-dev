import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AppStore } from '@fe/stores';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { TranslateService } from '@ngx-translate/core';
import { catchError, concatMap, EMPTY, switchMap, throttleTime } from 'rxjs';
import { ThemePreferences, ThemeService } from './theme-service';

@Injectable({ providedIn: 'root' })
export class ThemeSync {
  private readonly store = inject(AppStore);
  private readonly themes = inject(ThemeService);
  private readonly http = inject(HttpClient);
  private readonly snack = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);
  private readonly prefix = (inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api').replace(/^\/+|\/+$/g, '');
  private readonly url = '/' + (this.prefix ? this.prefix + '/' : '') + 'authentication/profile/theme';
  private readonly account = computed(() => {
    const user = this.store.user();
    return user?.id || user?.email;
  });
  readonly loading = signal(false);

  constructor() {
    effect(onCleanup => {
      const account = this.account();
      untracked(() => {
        this.themes.restorePreferences(!!account);
        this.loading.set(!!account);
        if (!account) return;

        // Cancel reads, queued writes and pending timers when the account changes.
        const session = this.http.get<{ theme: ThemePreferences | null }>(this.url).pipe(
          switchMap(({ theme }) => {
            this.themes.restorePreferences(true, theme);
            this.loading.set(false);
            return this.themes.changes$.pipe(
              throttleTime(250, undefined, { leading: true, trailing: true }),
              concatMap(settings => this.http.put<void>(this.url, settings).pipe(
                catchError(() => {
                  this.showError();
                  return EMPTY;
                }),
              )),
            );
          }),
        ).subscribe({
          error: () => {
            this.loading.set(false);
            this.showError();
          },
        });
        onCleanup(() => session.unsubscribe());
      });
    });
  }

  private showError() {
    this.snack.open(this.translate.instant('theme.syncError'), this.translate.instant('common.close'));
  }
}
