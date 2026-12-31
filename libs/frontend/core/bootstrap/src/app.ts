import { Component, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStore } from '@fe/stores';
import { TranslateService } from '@ngx-translate/core';
import { IdleTimeoutService } from './idle-timeout';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  constructor() {
    inject(IdleTimeoutService);
    const store = inject(AppStore);
    const translate = inject(TranslateService);
    effect(() => {
      const languages = store['availableLanguages']();
      if (languages.length) translate.addLangs(languages);
    });
    effect(() => {
      const language = store['selectedLanguage']();
      if (language && language !== translate.getCurrentLang())
        translate.use(language);
    });
  }
}
