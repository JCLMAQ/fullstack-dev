import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink, RouterOutlet } from '@angular/router';
import { IamAuth } from '@fe/auth';
import { ADMIN_LAYOUT } from '@fe/tokens';
import { AppStore } from '@fe/stores';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'lib-welcome',
  imports: [RouterLink, RouterOutlet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class Welcome {
  protected readonly signingIn = signal(false);
  protected readonly space = inject(ADMIN_LAYOUT) ? 'admin' : 'client';
  protected readonly auth = inject(IamAuth);
  protected readonly store = inject(AppStore);
  protected readonly languages = [
    { code: 'fr', name: 'Français' },
    { code: 'nl', name: 'Nederlands' },
    { code: 'de', name: 'Deutsch' },
    { code: 'en', name: 'English' },
  ];

  constructor() {
    const translate = inject(TranslateService);
    const title = inject(Title);
    const heading = translate.translate(`PORTAL_WELCOME.${this.space}.title`);
    translate.addLangs(this.languages.map((lang) => lang.code));
    if (
      !this.languages.some(
        (lang) => lang.code === this.store.selectedLanguage(),
      )
    ) {
      this.store.switchLanguage('fr');
    }
    const login = translate.translate('LOGIN.title');
    effect(() => title.setTitle(String(this.signingIn() ? login() : heading())));
  }
}
