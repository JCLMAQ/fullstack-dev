import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { CompanyBranding } from '../../services/themes/company-branding';
import { ThemeService } from '../../services/themes/theme-service';

@Component({
  selector: 'lib-company-branding-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, TranslatePipe],
  templateUrl: './company-branding-dialog.html',
  styles: `
    label {
      display: grid;
      gap: 8px;
      margin-block: 16px 6px;
      font-weight: 500;
    }
    select,
    div {
      padding: 12px;
      border-radius: 8px;
      font: inherit;
    }
    div {
      margin-top: 8px;
    }
    div label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 4px 0;
    }
    img {
      display: block;
      max-width: 100%;
      max-height: 96px;
      margin-top: 12px;
    }
    p {
      color: var(--mat-sys-error);
    }
  `,
})
export class CompanyBrandingDialog {
  private readonly ref = inject(MatDialogRef<CompanyBrandingDialog>);
  private readonly branding = inject(CompanyBranding);
  private readonly untilClosed = takeUntilDestroyed();
  readonly themes = inject(ThemeService);
  readonly company = this.branding.company()!;
  readonly logo = signal(this.branding.appearance()!.logo);
  readonly theme = signal(this.branding.appearance()!.theme);
  readonly keys = ['primary', 'primaryLight'] as const;
  readonly modes = ['light', 'dark'] as const;
  readonly error = signal('');
  readonly saving = signal(false);
  readonly reading = signal(false);

  constructor() {
    effect(() => {
      if (this.branding.company() !== this.company) this.ref.close();
    });
  }

  pick(id: string) {
    this.theme.set(id ? this.themes.colorsFor(id) : null);
  }

  rgb(hex: string) {
    return hex.length < 6
      ? '#' +
          hex
            .slice(1, 4)
            .split('')
            .map((c) => c + c)
            .join('')
      : hex.slice(0, 7);
  }

  customize(
    mode: 'light' | 'dark',
    key: 'primary' | 'primaryLight',
    value: string,
  ) {
    const current = this.theme();
    if (!current) return;
    this.theme.set({
      ...current,
      color: 'easy',
      [mode]: { ...current[mode], [key]: value },
    });
  }

  choose(file?: File | null) {
    if (!file) return;
    this.error.set('');
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 1024 * 1024
    ) {
      this.error.set('Choisissez une image PNG, JPEG ou WebP de 1 Mo maximum.');
      return;
    }
    const reader = new FileReader();
    this.reading.set(true);
    reader.onload = () => this.logo.set(String(reader.result));
    reader.onerror = () => this.error.set('Lecture impossible.');
    reader.onloadend = () => this.reading.set(false);
    reader.readAsDataURL(file);
  }

  save() {
    this.saving.set(true);
    this.ref.disableClose = true;
    this.branding
      .save(this.company, { logo: this.logo(), theme: this.theme() })
      .pipe(this.untilClosed)
      .subscribe({
        next: () => this.ref.close(),
        error: () => {
          this.ref.disableClose = false;
          this.saving.set(false);
          this.error.set(
            'Enregistrement impossible. Vérifiez le logo et vos droits.',
          );
        },
      });
  }
}
