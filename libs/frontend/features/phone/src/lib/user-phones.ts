import { ChangeDetectionStrategy, Component, inject, input, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PhoneNumberInput } from './phone-number/phone-number-input';
import { PhoneService } from './services/phone-service';

@Component({
  selector: 'lib-user-phones',
  imports: [PhoneNumberInput, MatButtonModule, MatIconModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (phones.isLoading()) {
      <p role="status">{{ 'userProfile.phones.loading' | translate }}</p>
    } @else if (phones.error()) {
      <p role="alert">{{ 'userProfile.phones.error' | translate }}</p>
      <button type="button" mat-button (click)="phones.reload()">
        {{ 'userProfile.phones.retry' | translate }}
      </button>
    } @else {
      @for (phone of phones.value(); track phone.id) {
        <article>
          <a [routerLink]="['/phones/detail', phone.id]"
             [queryParams]="origin() === 'profile' ? { fromProfile: true } : { fromUser: userId(), mode: origin() }">
            {{ ('userProfile.phones.' + (phone.phoneType || 'Other')) | translate }} · {{ phone.countryIso }}
            @if (phone.extension) {
              {{ 'userProfile.phones.extension' | translate }} {{ phone.extension }}
            }
            @if (phone.isPrimary) {
              <b>{{ 'userProfile.phones.primary' | translate }}</b>
            }
            <mat-icon>chevron_right</mat-icon>
          </a>
          <lib-phone-number
            [initialValue]="phone.number"
            [autoSelectedCountry]="phone.countryIso.toLowerCase()"
            [autoIpLookup]="false"
            [readOnly]="true"
            [enableI18n]="true"
            [hidePhoneIcon]="true"
            appearance="fill"
          />
        </article>
      } @empty {
        <p>{{ 'userProfile.phones.empty' | translate }}</p>
      }
    }
  `,
  styles: `
    :host { display: block; padding: 12px 0; }
    article + article { margin-top: 16px; }
    a { display: flex; align-items: center; gap: 12px; padding: 8px;
        text-decoration: none; color: var(--mat-sys-on-surface); border-radius: 12px; }
    a:hover, a:focus-visible { background: var(--mat-sys-surface-container); }
    mat-icon { margin-left: auto; flex-shrink: 0; color: var(--mat-sys-primary); }
    b { font-size: 0.8rem; border-radius: 16px; padding: 4px 8px;
        color: var(--mat-sys-on-secondary-container); background: var(--mat-sys-secondary-container); }
  `,
})
export class UserPhones {
  readonly origin = input<'view' | 'edit' | 'add' | 'profile'>('view');
  readonly userId = input.required<string | undefined>();
  private readonly service = inject(PhoneService);
  protected readonly phones = resource({
    params: () => this.userId() || undefined,
    loader: ({ params }) => this.service.getPhonesByUserId(params),
    defaultValue: [],
  });
}
