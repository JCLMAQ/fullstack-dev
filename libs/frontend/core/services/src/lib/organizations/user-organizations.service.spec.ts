import { inject } from '@angular/core';
import { InMemoryCache } from '@apollo/client/core';
import { provideApollo } from 'apollo-angular';
import { HttpLink } from 'apollo-angular/http';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { UserOrganizationsService } from './user-organizations.service';

describe(UserOrganizationsService.name, () => {
  it('only requests organizations for the current user and clears them on logout', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ENVIRONMENT_TOKEN,
          useValue: { API_BACKEND_PREFIX: '/api/' },
        },
      ],
    });

    const userId = signal<string | undefined>(undefined);
    const http = TestBed.inject(HttpTestingController);
    const organizations = TestBed.runInInjectionContext(() =>
      TestBed.inject(UserOrganizationsService).getResource(userId),
    );

    TestBed.tick();
    http.expectNone(() => true);
    expect(organizations.value()).toEqual([]);

    userId.set('user/1');
    TestBed.tick();
    const firstRequest = http.expectOne('api/users/user%2F1/organizations');
    expect(firstRequest.request.method).toBe('GET');
    firstRequest.flush([{ id: 'org-1', name: 'First organization' }]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(organizations.value()).toMatchObject([{ id: 'org-1' }]);

    userId.set('user-2');
    TestBed.tick();
    expect(organizations.value()).toEqual([]);
    http
      .expectOne('api/users/user-2/organizations')
      .flush([{ id: 'org-2', name: 'Second organization' }]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(organizations.value()).toMatchObject([{ id: 'org-2' }]);

    userId.set(undefined);
    TestBed.tick();
    expect(organizations.value()).toEqual([]);
    http.verify();
  });

  it('uses the JWT for the viewer, clears stale data and ignores mismatched identities', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApollo(() => ({
          cache: new InMemoryCache(),
          link: inject(HttpLink).create({ uri: '/api/graphql' }),
        })),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    const id = signal<string | undefined>(undefined);
    const http = TestBed.inject(HttpTestingController);
    const resource = TestBed.runInInjectionContext(() =>
      TestBed.inject(UserOrganizationsService).viewerOrganizations(id),
    );
    const tick = async () => {
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve, 0));
      TestBed.tick();
    };
    await tick();
    http.expectNone('/api/graphql');
    id.set('first');
    await tick();
    const first = http.expectOne('/api/graphql');
    expect(first.request.body.operationName).toBe('ViewerOrganizations');
    expect(first.request.body.variables).toEqual({});
    const data = {
      viewer: { id: 'first', organizations: [{ id: 'one', name: 'One' }] },
    };
    first.flush({ data });
    await tick();
    expect(resource.value()).toEqual(data.viewer.organizations);
    id.set('second');
    await tick();
    expect(resource.value()).toEqual([]);
    http.expectOne('/api/graphql').flush({ data });
    await tick();
    expect(resource.value()).toEqual([]);
    id.set(undefined);
    await tick();
    expect(resource.value()).toEqual([]);
    http.verify();
  });
});
