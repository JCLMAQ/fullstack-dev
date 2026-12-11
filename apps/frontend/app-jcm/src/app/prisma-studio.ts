import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IamAuth } from '@fe/auth';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { createStudioBFFClient } from '@prisma/studio-core/data/bff';
import { createPostgresAdapter } from '@prisma/studio-core/data/postgres-core';
import { Studio } from '@prisma/studio-core/ui';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { firstValueFrom, fromEvent, NEVER, takeUntil } from 'rxjs';

@Component({
  selector: 'app-prisma-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .prisma-studio-container {
      height: 100dvh;
    }
  `,
  template: `
    @if (message()) {
      <p role="status">{{ message() }}</p>
    } @else {
      <link rel="stylesheet" [href]="stylesheet">
    }
    <div #studio class="prisma-studio-container" [hidden]="!!message()"></div>
  `,
})
export class PrismaStudio {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(IamAuth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly studio = viewChild.required<ElementRef<HTMLDivElement>>('studio');
  private readonly prefix = (inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api')
    .replace(/^\/+|\/+$/g, '');
  private readonly url = this.prefix ? `/${this.prefix}/studio` : '/studio';
  protected readonly stylesheet = 'assets/prisma-studio/index.css';
  protected readonly message = signal('Chargement de Prisma Studio…');

  constructor() {
    afterNextRender(() => {
      if (!this.auth.getAccessToken() && !this.auth.getRefreshToken()) {
        this.message.set('Connectez-vous avec un compte SUPERADMIN pour accéder à Prisma Studio.');
        return;
      }

      this.http.get(this.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.mountStudio(),
        error: (error: HttpErrorResponse) => {
          switch (error.status) {
            case 401:
              this.message.set('Reconnectez-vous pour accéder à Prisma Studio.');
              break;
            case 403:
              this.message.set('Le rôle SUPERADMIN est requis pour accéder à Prisma Studio.');
              break;
            case 404:
              this.message.set('Prisma Studio est indisponible (404). Vérifiez son activation dans NestJS.');
              break;
            case 0:
            case 502:
            case 503:
            case 504:
              this.message.set('Le serveur de Prisma Studio est injoignable.');
              break;
            default:
              this.message.set(`Prisma Studio est indisponible${error.status ? ` (HTTP ${error.status})` : ''}.`);
          }
        },
      });
    });
  }

  private mountStudio() {
    const executor = createStudioBFFClient({
      url: this.url,
      fetch: async (_input, options) => {
        const abortSignal = options?.signal;
        abortSignal?.throwIfAborted();

        try {
          const response = await firstValueFrom(this.http.post(this.url, options?.body, {
            headers: { 'Content-Type': 'application/json' },
            observe: 'response',
            responseType: 'text',
          }).pipe(
            takeUntil(abortSignal ? fromEvent(abortSignal, 'abort') : NEVER),
            takeUntilDestroyed(this.destroyRef),
          ));
          return new Response(response.body, { status: response.status });
        } catch (error) {
          abortSignal?.throwIfAborted();
          if (error instanceof HttpErrorResponse && error.status > 0) {
            return new Response(`Prisma Studio HTTP ${error.status}`, { status: error.status });
          }
          throw error;
        }
      },
    });
    const adapter = createPostgresAdapter({ executor });
    const root = createRoot(this.studio().nativeElement);
    this.destroyRef.onDestroy(() => root.unmount());
    this.message.set('');
    root.render(createElement(Studio, { adapter }));
  }
}
