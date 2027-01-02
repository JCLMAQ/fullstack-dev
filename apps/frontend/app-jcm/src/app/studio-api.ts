import { inject, Injectable } from '@angular/core';
import { DestroyRef } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { createStudioBFFClient } from '@prisma/studio-core/data/bff';
import { firstValueFrom, fromEvent, NEVER, takeUntil } from 'rxjs';

@Injectable()
export class StudioApi {
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private readonly url = this.prefix ? `/${this.prefix}/studio` : '/studio';
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  checkAccess() {
    return this.http.get(this.url);
  }
  executor() {
    return createStudioBFFClient({
      url: this.url,
      fetch: async (_input, options) => {
        const abortSignal = options?.signal;
        abortSignal?.throwIfAborted();

        try {
          const response = await firstValueFrom(
            this.http
              .post(this.url, options?.body, {
                headers: { 'Content-Type': 'application/json' },
                observe: 'response',
                responseType: 'text',
              })
              .pipe(
                takeUntil(
                  abortSignal ? fromEvent(abortSignal, 'abort') : NEVER,
                ),
                takeUntilDestroyed(this.destroyRef),
              ),
          );
          return new Response(response.body, { status: response.status });
        } catch (error) {
          abortSignal?.throwIfAborted();
          if (error instanceof HttpErrorResponse && error.status > 0) {
            return new Response(`Prisma Studio HTTP ${error.status}`, {
              status: error.status,
            });
          }
          throw error;
        }
      },
    });
  }
}
