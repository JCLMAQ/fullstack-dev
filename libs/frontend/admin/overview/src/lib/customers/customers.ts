import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { subscriptions } from '../subscriptions';

@Component({
  selector: 'lib-admin-customers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatCardModule,
    MatProgressBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    RouterLink,
  ],
  templateUrl: './customers.html',
  styleUrl: './customers.scss',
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
