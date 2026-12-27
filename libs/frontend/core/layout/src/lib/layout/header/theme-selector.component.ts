import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ThemeService, colorKeys } from '../../services/themes/theme-service';
import { MatDialogModule } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'lib-theme-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, TranslatePipe, MatButtonModule, MatFormFieldModule, MatInput],
  template: `
    <h2 mat-dialog-title>{{ 'theme.yourTheme' | translate }}</h2>
    <mat-dialog-content>
      <div class="flex-row presets">
        @for (theme of theming.definedThemes; track theme.id) {
          <button mat-raised-button (click)="theming.applyTheme(theme)">
            {{ ('theme.presets.' + theme.id) | translate }}
          </button>
        }
      </div>

      @for (key of fields; track key) {
        @let value = theming.palette()[key];
        @let label = ('theme.' + key) | translate;
        <div class="field" tabindex="-1" (keydown.escape)="closePalette($event, trigger)">
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ label }}</mat-label>
            <input matInput #text [value]="value" pattern="#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})" required
              (blur)="text.value = theming.palette()[key]"
              (input)="theming.setColor(key, text.value)" />
            <button #trigger matSuffix type="button" class="trigger"
              [attr.aria-label]="label"
              [attr.aria-expanded]="active() === key"
              (click)="active.set(active() === key ? null : key)">
              <span class="sample" [style.background-color]="value"></span>
              <span aria-hidden="true" class="arrow"></span>
            </button>
          </mat-form-field>
          @if (active() === key) {
            <div class="palette" role="group" [attr.aria-label]="label">
              <div class="swatches">
                @for (color of colors; track color) {
                  <button type="button" class="sample" [style.background-color]="color"
                    [title]="color" [attr.aria-label]="label + ' ' + color"
                    [attr.aria-pressed]="rgb(value) === color"
                    (click)="theming.setColor(key, color + alpha(value))">
                  </button>
                }
              </div>
              <label>
                {{ 'theme.custom' | translate }}
                <input type="color" #picker [value]="rgb(value)"
                  [attr.aria-label]="label"
                  (input)="theming.setColor(key, picker.value + alpha(value))" />
              </label>
            </div>
          }
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions>
      <button mat-button mat-dialog-close>{{ 'common.close' | translate }}</button>
      @if (theming.currentColorTheme().id !== 'easy') {
        <button mat-flat-button mat-dialog-close (click)="theming.setColorTheme('easy')">{{ 'theme.apply' | translate }}</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .presets { display: flex; flex-wrap: wrap; gap: 8px; }
    .field { margin-top: 16px; }
    mat-form-field { width: 100%; }
    .trigger, label {
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;
    }
    .trigger { padding: 8px 14px 8px 6px; }
    .arrow {
      width: 8px;
      height: 8px;
      border: solid currentColor;
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
    [aria-expanded="true"] .arrow { transform: rotate(225deg); }
    .palette {
      margin-top: 6px;
      padding: 12px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    .swatches {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      justify-items: center;
      row-gap: 9px;
    }
    .sample {
      width: min(30px, 8vw);
      height: min(30px, 8vw);
      border-radius: 50%;
      border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    }
    [aria-pressed="true"], button:focus-visible, input[type=color]:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
    label { justify-content: space-between; margin-top: 12px; }
    input[type=color] { width: 54px; height: 36px; cursor: pointer; }
  `,
})
export class ThemeSelectorComponent {
  readonly theming = inject(ThemeService);
  readonly fields = colorKeys;
  readonly active = signal<typeof colorKeys[number] | null>(null);
  readonly colors = [
    '#fee2e2', '#ffedd5', '#fef3c7', '#dcfce7', '#ccfbf1', '#e0f2fe',
    '#dc2626', '#ea580c', '#d97706', '#15803d', '#0f766e', '#046e8f',
    '#073763', '#2563eb', '#4f46e5', '#9333ea', '#be185d', '#7d1135',
    '#000000', '#334155', '#64748b', '#dce3e9', '#fbfcfe', '#ffffff',
  ];

  // The native color input accepts RGB. Keep the existing alpha for Ripple.
  private hex(value: string) {
    const color = value.trim().toLowerCase();
    if (color === 'white') return '#ffffff';
    if (/^#[\da-f]{3,4}$/.test(color)) {
      return '#' + [...color.slice(1)].map(c => c + c).join('');
    }
    return /^#[\da-f]{6}([\da-f]{2})?$/.test(color) ? color : '#000000';
  }

  rgb(value: string) {
    return this.hex(value).slice(0, 7);
  }

  alpha(value: string) {
    return this.hex(value).slice(7);
  }

  closePalette(event: Event, trigger: HTMLButtonElement) {
    if (!this.active()) return;
    event.stopPropagation();
    this.active.set(null);
    trigger.focus();
  }
}
