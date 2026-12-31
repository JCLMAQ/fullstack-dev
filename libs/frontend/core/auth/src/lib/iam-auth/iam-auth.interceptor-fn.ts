import {
  HttpErrorResponse,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { from, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { IamAuth } from './iam-auth';

export const iamAuthInterceptorFn: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  // A sign-in starts a new session. Never send or refresh an older session here.
  if (req.url.endsWith('/authentication/sign-in')) return next(req);

  const iamAuth = inject(IamAuth);
  const accessToken = iamAuth.getAccessToken();
  if (!accessToken) return next(req);

  const authReq = req.clone({
    setHeaders: { Authorization: `Bearer ${accessToken}` },
  });
  if (
    req.url.endsWith('/authentication/refresh-tokens') ||
    req.url.endsWith('/authentication/logout')
  )
    return next(authReq);

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status !== 401 || iamAuth.getAccessToken() !== accessToken) {
        return throwError(() => error);
      }
      return from(iamAuth.refreshToken()).pipe(
        catchError((refreshError) => {
          if (iamAuth.getAccessToken() === accessToken) void iamAuth.logout();
          return throwError(() => refreshError);
        }),
        switchMap((tokens) =>
          next(
            req.clone({
              setHeaders: { Authorization: `Bearer ${tokens.accessToken}` },
            }),
          ),
        ),
      );
    }),
  );
};
