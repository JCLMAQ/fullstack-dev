import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';
interface Company {
  id: string;
  name: string;
  status: 'ACTIVE' | 'INVITED';
  company: string;
  admin: boolean;
}
export interface Overview {
  userId: string;
  companies: Company[];
}

@Injectable()
export class DiscoveryApi {
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private readonly url = (this.prefix ? '/' + this.prefix : '') + '/discovery';
  private readonly http = inject(HttpClient);
  overview() {
    return firstValueFrom(this.http.get<Overview>(this.url));
  }
  execute(path: string, body: object) {
    return firstValueFrom(this.http.post(this.url + '/' + path, body));
  }
}
