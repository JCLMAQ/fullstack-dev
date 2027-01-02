import { StudioApi } from './studio-api';
import { HttpErrorResponse } from '@angular/common/http';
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
import { createPostgresAdapter } from '@prisma/studio-core/data/postgres-core';
import { Studio } from '@prisma/studio-core/ui';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

@Component({
  providers: [StudioApi],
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
  private readonly api = inject(StudioApi);
  private readonly auth = inject(IamAuth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly studio = viewChild.required<ElementRef<HTMLDivElement>>('studio');
  protected readonly stylesheet = 'assets/prisma-studio/index.css';
  protected readonly message = signal('Chargement de Prisma Studio…');

  constructor() {
    afterNextRender(() => {
      if (!this.auth.getAccessToken() && !this.auth.getRefreshToken()) {
        this.message.set('Connectez-vous avec un compte SUPERADMIN pour accéder à Prisma Studio.');
        return;
      }

      this.api.checkAccess().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
    const adapter = createPostgresAdapter({ executor: this.api.executor() });
    const root = createRoot(this.studio().nativeElement);
    this.destroyRef.onDestroy(() => root.unmount());
    this.message.set('');
    root.render(createElement(Studio, { adapter }));
  }
}
