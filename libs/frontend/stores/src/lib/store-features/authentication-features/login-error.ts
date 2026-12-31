import { HttpErrorResponse } from '@angular/common/http';

export function loginErrorKey(error: unknown) {
  if (error instanceof HttpErrorResponse) {
    if (
      error.status === 401 &&
      error.url?.endsWith('/authentication/sign-in')
    ) {
      if (error.error?.message === '2FA code is required')
        return 'LOGIN.twoFactorRequired';
      return 'LOGIN.invalidCredentials';
    }
    if (error.status === 0 || error.status >= 500)
      return 'LOGIN.serviceUnavailable';
  }
  return 'LOGIN.sessionFailed';
}
