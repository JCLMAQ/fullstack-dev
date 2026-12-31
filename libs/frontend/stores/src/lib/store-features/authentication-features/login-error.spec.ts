import { HttpErrorResponse } from '@angular/common/http';
import { loginErrorKey } from './login-error';

it('only reports invalid credentials for a rejected sign-in', () => {
  const url = 'api/authentication/sign-in';
  expect(loginErrorKey(new HttpErrorResponse({ url, status: 401 }))).toBe(
    'LOGIN.invalidCredentials',
  );
  expect(loginErrorKey(new HttpErrorResponse({ url, status: 503 }))).toBe(
    'LOGIN.serviceUnavailable',
  );
  expect(loginErrorKey(new HttpErrorResponse({ url, status: 0 }))).toBe(
    'LOGIN.serviceUnavailable',
  );
  expect(
    loginErrorKey(
      new HttpErrorResponse({
        url: '/api/authentication/profile',
        status: 401,
      }),
    ),
  ).toBe('LOGIN.sessionFailed');
  expect(loginErrorKey(new Error('Profil indisponible'))).toBe(
    'LOGIN.sessionFailed',
  );
});
