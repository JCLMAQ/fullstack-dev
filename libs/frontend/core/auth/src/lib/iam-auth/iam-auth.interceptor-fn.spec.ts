import {
  HttpErrorResponse,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { jest } from '@jest/globals';
import { firstValueFrom, of, throwError } from 'rxjs';
import { IamAuth } from './iam-auth';
import { iamAuthInterceptorFn } from './iam-auth.interceptor-fn';

describe('IAM session handling', () => {
  const refreshToken = jest.fn(async () => ({ accessToken: 'new' }));
  const logout = jest.fn();
  let token: string | undefined;
  beforeEach(() => {
    jest.clearAllMocks();
    token = 'old';
    TestBed.configureTestingModule({
      providers: [
        {
          provide: IamAuth,
          useValue: { getAccessToken: () => token, refreshToken, logout },
        },
      ],
    });
  });

  it.each(['/api/words', 'api/authentication/sign-in'])(
    'propagates a 401 from %s without refreshing or logging out',
    async (url) => {
      if (url === '/api/words') token = undefined;
      const failure = new HttpErrorResponse({ url, status: 401 });
      const result = TestBed.runInInjectionContext(() =>
        iamAuthInterceptorFn(new HttpRequest('POST', url, {}), (req) => {
          expect(req.headers.has('Authorization')).toBe(false);
          return throwError(() => failure);
        }),
      );
      await expect(firstValueFrom(result)).rejects.toBe(failure);
      expect(refreshToken).not.toHaveBeenCalled();
      expect(logout).not.toHaveBeenCalled();
    },
  );

  it('still renews an expired authenticated request once', async () => {
    const result = TestBed.runInInjectionContext(() =>
      iamAuthInterceptorFn(
        new HttpRequest('GET', '/api/billing/catalog'),
        (req) =>
          req.headers.get('Authorization') === 'Bearer new'
            ? of(new HttpResponse({ status: 200 }))
            : throwError(() => new HttpErrorResponse({ status: 401 })),
      ),
    );
    await expect(firstValueFrom(result)).resolves.toMatchObject({
      status: 200,
    });
    expect(refreshToken).toHaveBeenCalledTimes(1);
  });
});
