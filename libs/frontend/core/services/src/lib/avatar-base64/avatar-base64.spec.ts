import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { TestBed } from '@angular/core/testing';

import { AvatarBase64 } from './avatar-base64';

describe('AvatarBase64', () => {
  let service: AvatarBase64;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    service = TestBed.inject(AvatarBase64);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
