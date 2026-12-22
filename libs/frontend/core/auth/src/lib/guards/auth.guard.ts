import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CanActivateFn, Router } from '@angular/router';
import { IamAuth } from '../iam-auth/iam-auth';

export const isUserAuthenticated: CanActivateFn = async () => {
  const auth = inject(IamAuth);
  const router = inject(Router);
  const snackbar = inject(MatSnackBar);

  if (auth.isAuthenticated()) return true;

  // Après rechargement, seul le serveur peut confirmer la session restaurée.
  if (auth.getAccessToken()) {
    const user = await auth.fetchUser();
    if (user?.id && auth.getAccessToken()) {
      auth.userSignal.set(user);
      auth.loginAsUser();
      return true;
    }
  }

  snackbar.open('Please Log in first', 'Close', {
    verticalPosition: 'top',
    horizontalPosition: 'right',
  });
  return router.parseUrl('/auth');
};
