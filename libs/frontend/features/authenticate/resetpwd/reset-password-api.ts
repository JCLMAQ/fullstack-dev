import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';

@Injectable()
export class ResetPasswordApi {
  private readonly http = inject(HttpClient);
  private readonly environment = inject(ENVIRONMENT_TOKEN);
  verifyToken(token: string) {
    const apiPrefix = this.environment.API_BACKEND_PREFIX?.replace(
      /^\//,
      '',
    ).replace(/\/$/, '');
    const apiUrl = `${apiPrefix}/authentication/reset-password/${token}`;

    return this.http.get<{ valid: boolean; message: string }>(apiUrl);
  }
}
