import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'lib-admin-billing',
  imports: [MatButton, MatProgressBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-billing.html',
  styleUrl: './admin-billing.scss',
})
export class AdminBilling {
  readonly heading = input.required<string>();
  readonly busy = input.required<boolean>();
  readonly message = input.required<string>();
}
