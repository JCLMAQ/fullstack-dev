import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { TestBed } from '@angular/core/testing';

import { ChangePwdService } from './changepwd-service';

describe('ChangePwdService', () => {
  let service: ChangePwdService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    service = TestBed.inject(ChangePwdService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
