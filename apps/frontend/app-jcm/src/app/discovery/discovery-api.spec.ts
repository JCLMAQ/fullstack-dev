import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { DiscoveryApi } from './discovery-api';

describe('DiscoveryApi', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DiscoveryApi,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ENVIRONMENT_TOKEN,
          useValue: { API_BACKEND_PREFIX: '/api/' },
        },
      ],
    });
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('loads the overview with a normalized API prefix', async () => {
    const overview = TestBed.inject(DiscoveryApi).overview();
    const response = { userId: 'u1', companies: [] };
    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'GET', url: '/api/discovery' })
      .flush(response);
    await expect(overview).resolves.toEqual(response);
  });

  it('preserves the action body and propagates HTTP errors to the view', async () => {
    const result = TestBed.inject(DiscoveryApi).execute('demo/invite', {
      id: 'u1',
    });
    const request = TestBed.inject(HttpTestingController).expectOne({
      method: 'POST',
      url: '/api/discovery/demo/invite',
    });
    expect(request.request.body).toEqual({ id: 'u1' });
    request.flush(
      { message: 'refus' },
      { status: 403, statusText: 'Forbidden' },
    );
    await expect(result).rejects.toMatchObject({
      status: 403,
      error: { message: 'refus' },
    });
  });
});
