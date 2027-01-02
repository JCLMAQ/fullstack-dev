import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { By } from '@angular/platform-browser';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideRouter, Router, RouterLink } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PhoneStore } from '../store/phone-store';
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
        provideRouter([{ path: 'phone/:id', component: PhoneDetail }]),
        { provide: PhoneStore, useValue: { phoneEntities: () => [{ id: 8 }, { id: 3 }, { id: 21 }] } },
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
    const harness = await RouterTestingHarness.create();
    const loaded = await harness.navigateByUrl('/phone/1', PhoneDetail);
    expect(loaded.isLoading()).toBe(true);
    TestBed.inject(HttpTestingController).expectOne('api/phones/1').flush({
      id: 1,
      userId: 'owner',
      countryIso: 'FR',
      countryCode: '+33',
      number: '0612345678',
    });
    await harness.fixture.whenStable();
    harness.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(loaded.phoneState().number).toBe('0612345678');
    expect(loaded.isLoading()).toBe(false);
    const input = harness.routeNativeElement?.querySelector<HTMLInputElement>('input[type="tel"]');
    expect(input?.value).toBe('06 12 34 56 78');
    const prefix = harness.routeNativeElement?.querySelector<HTMLInputElement>('.prefix-form-field input');
    expect(prefix?.value).toBe('+33');
  });

  it('keeps the original profile when browsing other phones', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/?fromUser=first&mode=edit');
    component.phoneState.update((state) => ({ ...state, id: 3, userId: 'other' }));
    fixture.detectChanges();
    const urls = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map((link) => link.injector.get(RouterLink).urlTree?.toString());
    expect(urls).toEqual([
      '/users/detail/first?tab=phones&mode=edit',
      '/phones/detail/8?fromUser=first&mode=edit',
      '/phones/detail/21?fromUser=first&mode=edit',
    ]);
  });

  it('returns to the personal profile or the phone owner for a direct visit', async () => {
    component.phoneState.update((state) => ({ ...state, id: 3, userId: 'owner' }));
    fixture.detectChanges();
    const back = () => fixture.nativeElement.querySelector('a[mat-button]').getAttribute('href');
    expect(back()).toBe('/users/detail/owner?tab=phones&mode=view');
    await TestBed.inject(Router).navigateByUrl('/?fromProfile=true');
    fixture.detectChanges();
    expect(back()).toBe('/users/userprofile?tab=phones');
  });

  it('disables the arrows at the ends of the list in display order', () => {
    for (const [index, id] of [8, 3, 21].entries()) {
      component.phoneState.update((state) => ({ ...state, id }));
      fixture.detectChanges();
      const buttons = fixture.nativeElement.querySelectorAll('nav button');
      const links = fixture.debugElement
        .queryAll(By.directive(RouterLink))
        .map((link) => link.injector.get(RouterLink).urlTree?.toString());
      expect(links).toEqual([
        [undefined, '/phones/detail/8', '/phones/detail/3'][index],
        ['/phones/detail/3', '/phones/detail/21', undefined][index],
      ]);
      expect(buttons[0].disabled).toBe(index === 0);
      expect(buttons[1].disabled).toBe(index === 2);
      expect(fixture.nativeElement.querySelector('nav > span').textContent).toBe(`${index + 1} / 3`);
    }
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
