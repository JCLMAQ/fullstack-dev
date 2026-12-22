import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot } from '@angular/router';
import { jest } from '@jest/globals';
import { IamAuth } from '../iam-auth/iam-auth';
import { isUserAuthenticated } from './auth.guard';

describe('Phone route session', () => {
  const check = () => TestBed.runInInjectionContext(() =>
    isUserAuthenticated(new ActivatedRouteSnapshot(), { url: '/phones' } as RouterStateSnapshot),
  );

  function setup(token?: string, user: { id: string } | null = null) {
    const auth = {
      isAuthenticated: () => !!auth.userSignal(),
      getAccessToken: () => token,
      fetchUser: jest.fn(async () => user),
      userSignal: signal<typeof user>(null),
      loginAsUser: jest.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: IamAuth, useValue: auth },
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
      ],
    });
    return auth;
  }

  it('restores a confirmed session once across repeated visits', async () => {
    const auth = setup('stored', { id: '1' });
    expect(await check()).toBe(true);
    expect(await check()).toBe(true);
    expect(auth.fetchUser).toHaveBeenCalledTimes(1);
    expect(auth.loginAsUser).toHaveBeenCalledTimes(1);
  });

  it('redirects when the server rejects the stored session', async () => {
    const auth = setup('expired');
    expect(String(await check())).toBe('/auth');
    expect(auth.loginAsUser).not.toHaveBeenCalled();
  });

  it('redirects without making a request when signed out', async () => {
    const auth = setup();
    expect(String(await check())).toBe('/auth');
    expect(auth.fetchUser).not.toHaveBeenCalled();
  });
});
