import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UserStorageService } from '@fe/auth';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { UserProfile } from './user-profile';

describe('UserProfile', () => {
  let component: UserProfile;
  let fixture: ComponentFixture<UserProfile>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
        { provide: UserStorageService, useValue: { user: () => ({ id: 'current' }) } },
        provideTranslateService(),
      ],
      imports: [UserProfile],
    }).compileComponents();

    fixture = TestBed.createComponent(UserProfile);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('opens the phones tab for the signed-in user', async () => {
    const http = TestBed.inject(HttpTestingController);
    http.expectNone('api/phones/user/current');
    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    expect(tabs[1].textContent).toContain('userProfile.phones.title');
    tabs[1].click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('lib-user-phones')).toBeTruthy();
    http.expectOne('api/phones/user/current').flush([]);
    await fixture.whenStable();
    http.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
