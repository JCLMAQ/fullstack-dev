import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PhoneDetail } from './phone-detail';

describe('PhoneDetail', () => {
  let component: PhoneDetail;
  let fixture: ComponentFixture<PhoneDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [PhoneDetail],
    }).compileComponents();

    fixture = TestBed.createComponent(PhoneDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('prefills the national number and country after loading a record', async () => {
    component.isLoading.set(true);
    fixture.detectChanges();
    component.phoneState.update(state => ({
      ...state, id: 1, countryIso: 'FR', countryCode: '+33', number: '0612345678',
    }));
    component.isLoading.set(false);
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="tel"]');
    expect(input.value).toBe('06 12 34 56 78');
    const prefix: HTMLInputElement = fixture.nativeElement.querySelector('.prefix-form-field input');
    expect(prefix.value).toBe('+33');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
