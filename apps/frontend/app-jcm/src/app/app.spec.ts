import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { By } from '@angular/platform-browser';
import { AppStore } from '@fe/stores';
import { provideTranslateService } from '@ngx-translate/core';
import { App } from './app';
import { IdleTimeoutService } from './idle-timeout';

describe('App', () => {
  it('renders the router outlet', () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: IdleTimeoutService, useValue: {} },
        {
          provide: AppStore,
          useValue: {
            availableLanguages: signal([]),
            selectedLanguage: signal(null),
            user: signal(null),
            authToken: signal(null),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(RouterOutlet))).not.toBeNull();
  });
});
