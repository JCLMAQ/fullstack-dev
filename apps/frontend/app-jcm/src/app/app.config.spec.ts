import { jest } from '@jest/globals';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { IAM_AUTH_TOKEN } from '@fe/tokens';
import { appConfig } from './app.config';

describe('App configuration', () => {
  it('keeps the existing client home for signed-in customers', async () => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const router = TestBed.inject(Router);
    const auth = TestBed.inject(IamAuth);
    const token = jest.spyOn(auth, 'getAccessToken').mockReturnValue(undefined);
    await router.navigateByUrl('/pages/home');
    expect(router.url).toBe('/');
    token.mockReturnValue('session');
    await router.navigateByUrl('/pages/home');
    expect(router.url).toBe('/pages/home');
  });

  it('provides the IAM implementation to the application store', () => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });

    expect(TestBed.inject(IAM_AUTH_TOKEN)).toBe(TestBed.inject(IamAuth));
    expect(TestBed.inject(AppStore)).toBeDefined();
  });
});
