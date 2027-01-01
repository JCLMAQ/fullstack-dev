import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { AppStore } from '@fe/stores';
import { firstValueFrom } from 'rxjs';
import { Simulation } from './simulation';

interface Company {
  id: string;
  name: string;
  status: 'ACTIVE' | 'INVITED';
  company: string;
  admin: boolean;
}
interface Overview {
  userId: string;
  companies: Company[];
}

@Component({
  selector: 'app-discovery',
  imports: [RouterLink, MatButtonModule, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './discovery.html',
  styleUrl: './discovery.scss',
})
export class Discovery {
  private readonly http = inject(HttpClient);
  private readonly store = inject(AppStore);
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private readonly url = (this.prefix ? '/' + this.prefix : '') + '/discovery';
  readonly overview = signal<Overview | null>(null);
  readonly active = computed(
    () => this.overview()?.companies.filter((c) => c.status === 'ACTIVE') ?? [],
  );
  readonly invitations = computed(
    () =>
      this.overview()?.companies.filter((c) => c.status === 'INVITED') ?? [],
  );
  readonly demo = signal<Simulation | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly confirmReset = signal(false);

  constructor() {
    void this.load();
  }
  async load(path = '', body: object = {}, success = '') {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (path) {
        await firstValueFrom(this.http.post(this.url + '/' + path, body));
        this.message.set(success);
        if (!path.endsWith('/invite')) await this.store['refreshUserData']();
      }
      this.overview.set(
        await firstValueFrom(this.http.get<Overview>(this.url)),
      );
    } catch (e) {
      this.error.set(
        e instanceof HttpErrorResponse &&
          e.status < 500 &&
          typeof e.error?.message === 'string'
          ? e.error.message
          : 'Opération impossible. Actualisez la liste et réessayez.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  explore() {
    const id = this.overview()?.userId;
    if (id) {
      this.demo.set(new Simulation(id));
      this.confirmReset.set(false);
    }
  }
}
