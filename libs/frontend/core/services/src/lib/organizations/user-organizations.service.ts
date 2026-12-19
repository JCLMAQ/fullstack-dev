import { rxResource } from '@angular/core/rxjs-interop';
import { Apollo } from 'apollo-angular';
import { map } from 'rxjs';
import { ViewerOrganizationsDocument } from './viewer.generated';
import { httpResource, type HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Organization } from '@db/prisma/frontend';
import { ApiConfig } from '../api-config/api-config';

@Injectable({ providedIn: 'root' })
export class UserOrganizationsService {
  private readonly apiPrefix = inject(ApiConfig)
    .getApiPrefix()
    .replace(/^\//, '')
    .replace(/\/$/, '');

  // The local id triggers a reload on account changes. Only the JWT identifies the viewer.
  viewerOrganizations(userId: () => string | null | undefined) {
    const apollo = inject(Apollo);
    return rxResource({
      params: () => userId() || undefined,
      defaultValue: [],
      stream: ({ params: id }) =>
        apollo
          .query({
            query: ViewerOrganizationsDocument,
            fetchPolicy: 'no-cache',
            context: { queryDeduplication: false },
          })
          .pipe(
            map(({ data }) =>
              data?.viewer?.id === id ? data.viewer.organizations : [],
            ),
          ),
    });
  }

  getResource(
    userId: () => string | null | undefined,
  ): HttpResourceRef<Organization[]> {
    return httpResource<Organization[]>(
      () => {
        const id = userId();
        return id
          ? `${this.apiPrefix}/users/${encodeURIComponent(id)}/organizations`
          : undefined;
      },
      { defaultValue: [] },
    );
  }
}
