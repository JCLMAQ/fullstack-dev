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

  getResource(userId: () => string | null | undefined): HttpResourceRef<Organization[]> {
    return httpResource<Organization[]>(() => {
      const id = userId();
      return id ? `${this.apiPrefix}/users/${encodeURIComponent(id)}/organizations` : undefined;
    }, { defaultValue: [] });
  }
}
