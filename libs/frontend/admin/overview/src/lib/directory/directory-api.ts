import { inject, Injectable } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';
export interface Company {
  id: string;
  legalName: string;
  code: string;
  tradeName?: string;
  enterpriseNumber?: string;
  vatNumber?: string;
  legalForm?: string;
  status: string;
  stage?: string;
  due?: string;
  subscription?: {
    status: string;
    seats: number;
    ends: string;
    price: { name: string };
  };
}
interface Person {
  firstName: string | null;
  lastName: string | null;
  email: string;
}
interface FileDetails {
  structures: {
    id: string;
    code: string;
    name: string;
    type: { name: string };
    active: boolean;
    parentId?: string;
  }[];
  members: { id: string; user: Person; status: string }[];
  roles: { membershipId: string; structureId?: string; name: string }[];
  contacts: {
    id: string;
    name: string;
    email?: string;
    position?: string;
    phone?: string;
  }[];
  history: {
    id: string;
    summary: string;
    channel: string;
    stage: string;
    followUp?: string;
    createdAt: string;
    actor: Person;
    contactId?: string;
  }[];
}

@Injectable()
export class DirectoryApi {
  private readonly prefix = inject(
    ENVIRONMENT_TOKEN,
  ).API_BACKEND_PREFIX.replace(/^\/+|\/+$/g, '');
  private readonly url =
    (this.prefix ? '/' + this.prefix : '') + '/platform/companies';
  private readonly http = inject(HttpClient);
  list() {
    return httpResource<Company[]>(() => this.url);
  }
  details(current: () => Company | undefined) {
    return httpResource<FileDetails>(() => {
      const company = current();
      return company
        ? this.url + '/' + encodeURIComponent(company.id)
        : undefined;
    });
  }
  save(path: string, data: Record<string, string>) {
    return firstValueFrom(
      this.http.post<{ id: string }>(this.url + path, data),
    );
  }
}
