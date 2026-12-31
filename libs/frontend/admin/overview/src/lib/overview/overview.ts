import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { MENU_ITEMS_TOKEN } from '@fe/tokens';
import { subscriptions } from '../subscriptions';

@Component({
  selector: 'lib-admin-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatButtonModule, MatProgressBarModule],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class Overview {
  private readonly menu = inject(MENU_ITEMS_TOKEN);
  readonly links = computed(() =>
    (Array.isArray(this.menu) ? this.menu : this.menu()).filter(
      (item) => item.route !== 'dashboard',
    ),
  );
  readonly contracts = subscriptions(() =>
    this.links().some(
      (item) => item.route === 'platform/billing/subscriptions',
    ),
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
