import { ADMIN_LAYOUT } from '@fe/tokens';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BillingInbox } from './billing-inbox';

@Component({
  selector: 'lib-billing-notices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatProgressBarModule,
  ],
  styles: `
    main {
      max-width: 48rem;
      margin: auto;
      padding: 1.5rem;
    }
    header,
    footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    mat-card {
      padding: 1rem;
      margin: 1rem 0;
      overflow-wrap: anywhere;
    }
    mat-card.unread {
      background: var(--mat-sys-surface-container);
      border-inline-start: 4px solid var(--mat-sys-primary);
    }
    time {
      font-size: 0.875rem;
    }
  `,
  template: `
    <main>
      <header>
        <h1>Notifications ({{ inbox.unread() }} non lues)</h1>
        <button matButton (click)="inbox.reload()">Actualiser</button>
      </header>
      <mat-checkbox
        [checked]="onlyUnread()"
        (change)="onlyUnread.set($event.checked)"
      >
        Non lues uniquement
      </mat-checkbox>
      @if (inbox.error()) {
        <p role="alert">{{ inbox.error() }}</p>
      } @else if (inbox.loading()) {
        <mat-progress-bar
          mode="indeterminate"
          aria-label="Chargement des notifications"
        />
      } @else {
        @for (item of visible(); track item.id) {
          <mat-card appearance="outlined" [class.unread]="!item.readAt">
            <header>
              <strong>{{ item.company }}</strong><time
                [attr.datetime]="item.createdAt"
                >{{ item.createdAt | date: 'dd/MM/yyyy HH:mm' }}</time
              >
            </header>
            <p>{{ item.message }}</p>
            <footer>
              @if (adminLayout) {
                <a matButton routerLink="/dashboard">Tableau de bord</a>
              } @else {
                <a matButton routerLink="/billing">Abonnements et licences</a>
              }
              @if (!item.readAt) {
                <button matButton="outlined" (click)="inbox.read(item.id)">
                  Marquer comme lue
                </button>
              } @else {
                <small
                  >Lue le {{ item.readAt | date: 'dd/MM/yyyy HH:mm' }}</small
                >
              }
            </footer>
          </mat-card>
        } @empty {
          <p>
            {{
              onlyUnread()
                ? 'Aucune notification non lue.'
                : 'Aucune notification.'
            }}
          </p>
        }
      }
    </main>
  `,
})
export class BillingNotices {
  readonly adminLayout = inject(ADMIN_LAYOUT);
  readonly inbox = inject(BillingInbox);
  readonly onlyUnread = signal(false);
  readonly visible = computed(() =>
    this.inbox.items().filter((n) => !this.onlyUnread() || !n.readAt),
  );
  constructor() {
    this.inbox.reload();
  }
}
