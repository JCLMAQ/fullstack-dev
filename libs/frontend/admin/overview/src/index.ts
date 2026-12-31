import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { ENVIRONMENT_TOKEN, MENU_ITEMS_TOKEN } from '@fe/tokens';

interface Subscription {
  companyId: string;
  legalName: string;
  name: string;
  seats: number;
  used: number;
  status: string;
  ends: string;
}

function subscriptions(enabled: () => boolean) {
  const prefix = inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX.replace(
    /^\/+|\/+$/g,
    '',
  );
  const url = (prefix ? '/' + prefix : '') + '/platform/billing/subscriptions';
  return httpResource<Subscription[]>(() => (enabled() ? url : undefined));
}

const styles = `
  :host {display:block;max-width:72rem;margin:auto}
  section {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:1rem;margin-block:1.5rem}
  strong {display:block;font:var(--mat-sys-headline-large);color:var(--mat-sys-primary)}
  nav,article {display:flex;align-items:center;gap:1rem;flex-wrap:wrap}
  article {border-bottom:1px solid var(--mat-sys-outline-variant);padding-block:1rem}
  article div {flex:1 1 14rem;overflow-wrap:anywhere}
  h2 {font:var(--mat-sys-title-medium);margin:0}
  mat-form-field {width:min(100%,28rem)}
`;

@Component({
  selector: 'lib-admin-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatButtonModule],
  styles,
  template: `
    <h1>Tableau de bord</h1>
    @if (contracts.isLoading()) {
      <p role="status">Chargement des contrats…</p>
    } @else if (contracts.error()) {
      <p role="alert">Contrats indisponibles.</p>
      <button matButton (click)="contracts.reload()">Réessayer</button>
    } @else if (contracts.value(); as rows) {
      <section>
        <mat-card appearance="outlined"
          ><mat-card-content
            >Entreprises abonnées<strong>{{
              rows.length
            }}</strong></mat-card-content
          ></mat-card
        >
        <mat-card appearance="outlined"
          ><mat-card-content
            >Licences utilisées<strong
              >{{ used() }} / {{ seats() }}</strong
            ></mat-card-content
          ></mat-card
        >
        <mat-card appearance="outlined"
          ><mat-card-content
            >Contrats en retard<strong>{{ late() }}</strong></mat-card-content
          ></mat-card
        >
      </section>
    }
    <h2>Gestion commerciale</h2>
    <nav>
      @for (item of links(); track item.route) {
        <a matButton="outlined" [routerLink]="['/' + item.route]">{{
          item.label
        }}</a>
      }
    </nav>
  `,
})
export class Overview {
  private readonly menu = inject(MENU_ITEMS_TOKEN);
  readonly links = computed(() =>
    (Array.isArray(this.menu) ? this.menu : this.menu()).filter(
      (item) => item.route !== 'dashboard',
    ),
  );
  readonly contracts = subscriptions(() =>
    this.links().some((item) => item.route === 'customers'),
  );
  readonly used = computed(() =>
    this.contracts.value()?.reduce((sum, c) => sum + c.used, 0),
  );
  readonly seats = computed(() =>
    this.contracts.value()?.reduce((sum, c) => sum + c.seats, 0),
  );
  readonly late = computed(
    () => this.contracts.value()?.filter((c) => c.status === 'PAST_DUE').length,
  );
}

@Component({
  selector: 'lib-admin-customers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    RouterLink,
  ],
  styles,
  template: `
    <h1>Entreprises abonnées</h1>
    <mat-form-field
      ><mat-label>Rechercher une entreprise ou une offre</mat-label>
      <input matInput type="search" #search (input)="query.set(search.value)" />
    </mat-form-field>
    @if (contracts.isLoading()) {
      <p role="status">Chargement…</p>
    } @else if (contracts.error()) {
      <p role="alert">Liste indisponible.</p>
      <button matButton (click)="contracts.reload()">Réessayer</button>
    } @else {
      @for (c of filtered(); track c.companyId) {
        <article>
          <div>
            <h2>{{ c.legalName }}</h2>
            {{ c.name }} · {{ labels[c.status] || c.status }}
          </div>
          <span>{{ c.used }} / {{ c.seats }} licences utilisées</span>
          <span>Échéance {{ c.ends | date: 'dd/MM/yyyy' }}</span>
          <a
            matButton
            routerLink="/platform/billing/subscriptions"
            [queryParams]="{ company: c.companyId }"
            >Voir le contrat</a
          >
        </article>
      } @empty {
        <p>Aucune entreprise trouvée.</p>
      }
    }
  `,
})
export class Customers {
  readonly contracts = subscriptions(() => true);
  readonly query = signal('');
  readonly labels: Record<string, string> = {
    ACTIVE: 'Actif',
    TRIAL: 'Essai',
    PAST_DUE: 'En retard',
    SUSPENDED: 'Suspendu',
    CANCELLED: 'Résilié',
    EXPIRED: 'Expiré',
  };
  readonly filtered = computed(() => {
    const term = this.query().trim().toLowerCase();
    return this.contracts
      .value()
      ?.filter((c) =>
        (c.legalName + ' ' + c.name).toLowerCase().includes(term),
      );
  });
}
