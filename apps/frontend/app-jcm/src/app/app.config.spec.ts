import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { IAM_AUTH_TOKEN } from '@fe/tokens';
import { appConfig } from './app.config';

describe('App configuration', () => {
  it('provides the IAM implementation to the application store', () => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });

    expect(TestBed.inject(IAM_AUTH_TOKEN)).toBe(TestBed.inject(IamAuth));
    expect(TestBed.inject(AppStore)).toBeDefined();
  });
});
