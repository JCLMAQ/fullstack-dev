import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { provideTranslateService } from '@ngx-translate/core';
import { UserPhones } from './user-phones';

describe('UserPhones', () => {
  it('loads only the current profile and clears the previous numbers on change', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UserPhones);
    const select = (id: string) => {
      fixture.componentRef.setInput('userId', id);
      fixture.detectChanges();
    };
    select('');
    http.expectNone(() => true);
    select('first');
    http.expectOne('api/phones/user/first').flush([
      { id: 7, number: '0612345678', countryIso: 'FR', phoneType: 'Mobile', isPrimary: true },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    const prefix = view.querySelector<HTMLInputElement>('.prefix-form-field input');
    const number = view.querySelector<HTMLInputElement>('input[type="tel"]');
    expect(view.querySelector('.country-code__fr')).toBeTruthy();
    expect(prefix?.value).toBe('+33');
    expect(number?.value).toBe('06 12 34 56 78');
    expect(prefix?.readOnly).toBe(true);
    expect(number?.readOnly).toBe(true);
    expect(view.querySelector('a')?.getAttribute('href')).toBe('/phones/detail/7?fromUser=first&mode=view');
    select('second');
    expect(view.querySelector('a')).toBeNull();
    http.expectOne('api/phones/user/second').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(view.textContent).toContain('userProfile.phones.empty');
    http.verify();
  });
});
