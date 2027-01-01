import { loginErrorKey } from './login-error';
import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { Organization, User } from '@db/prisma';
import { ADMIN_LAYOUT, IAM_AUTH_TOKEN } from '@fe/tokens';

// TODO Circular dependency avec IamAuth
import {
  ENVIRONMENT_TOKEN,
  LOCALSTORAGE_CLEANER_TOKEN,
  type Environment,
} from '@fe/tokens';
import {
  patchState,
  signalStoreFeature,
  SignalStoreFeature,
  withMethods,
  withProps,
} from '@ngrx/signals';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

/* tslint:disable:object-literal-type */
// export function withBooksFilter(books: Signal<Book[]>) {
//   return signalStoreFeature(
export function withAppAuthFeatures(availableLanguages: string[]): SignalStoreFeature {
  return signalStoreFeature(
    withProps(() => ({
      // _authService: inject(IamAuth),
      _authService: inject(IAM_AUTH_TOKEN),
      _router: inject(Router),
      _adminLayout: inject(ADMIN_LAYOUT),
      _snackbar: inject(MatSnackBar),
      _httpClient: inject(HttpClient),
        // Todo  refactor with httpResource
      _translate: inject(TranslateService),
      _localStorageCleaner: inject(LOCALSTORAGE_CLEANER_TOKEN),

    })),

    withMethods((store) => ({
      login: async (email: string, password: string) => {
        try {
          if (!email || !password) {
            store._snackbar.open('Enter an email and password.', 'Close', {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            });
            return;
          }
          // ILoginResponse & { user: User | null } & { organizations: Organization[]
          const loginResponse: { accessToken: string; refreshToken: string } & { user: User | null } & { organizations: Organization[] } =
            await store._authService.loginIamAuth(email, password);

          const user = loginResponse.user;

          let isLoggedIn = false;
          if (user) {
            isLoggedIn = true;
          } else {
            throw new Error('User data is null after login.');
          }

          const roles = user.Roles ?? (user as { Role?: string[] }).Role;
          const roleIsAdmin = Array.isArray(roles) &&
            roles.some(role => role === 'ADMIN' || role === 'SUPERADMIN');

          // Récupérer tous les IDs d'organisations liées à l'utilisateur
          const organizations = loginResponse.organizations ?? [];
          const orgId = organizations.length > 0 ? organizations.map((org: Organization) => org.id) : null;

          // const orgId = orgIds?.[0]; // Get orgId

          patchState(store, {
            user: user,
            orgId,
            authToken: loginResponse.accessToken,
            isAdmin: roleIsAdmin,
            isLoggedIn: isLoggedIn,
          });

          console.log('✅ Login successful:', {
            email,
            user: user?.email,
            orgId,
            hasToken: !!loginResponse.accessToken,
            isAdmin: roleIsAdmin,
            isLoggedIn: isLoggedIn,
          });

          store._router.navigate([!store._adminLayout && !orgId ? '/discovery' : '/pages/home']);

        } catch (error) {
          store._snackbar.open(
            store._translate.instant(loginErrorKey(error)),
            store._translate.instant('common.close'),
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );
          console.error(error);
        }
      },

      logout: async () => {

        // Récupérer la langue du navigateur AVANT le nettoyage
        const browserLang = store._translate.getBrowserLang() ?? 'en';
        // ✅ Maintenant availableLanguages est accessible via le store
        const supportedLangs = availableLanguages;
        const fallbackLang = supportedLangs.includes(browserLang) ? browserLang : supportedLangs[0] ?? 'en';

        // Nettoyage complet via le service d'authentification (backend + signaux)
        await store._authService.logout();
        // Nettoyage ciblé du localStorage (uniquement les clés utilisateur/session)
        [
          'authJwtToken',
          'refreshJwtToken',
          'user',
          'adminRole',
          'authenticated',
          'isAdmin',
          'orgId',
          'isLoggedIn',
          'accessToken',
          'refreshToken',
        ].forEach((key) => localStorage.removeItem(key));
        // Reset signaux globaux si besoin (user, tokens, etc.)
        store._localStorageCleaner.clearAllUserData(); // user and tokens
        patchState(store, {
          user: undefined,
          authToken: undefined,
          isAdmin: false,
          orgId: null,
          isLoggedIn: false,
          // Reset dictionaries
          _dictionaries: {},
          _dictionariesLoaded: false,
          _dictionariesLoading: false,
          _dictionariesError: null,
          selectedLanguage: browserLang,
        });

         // Mettre à jour localStorage et TranslateService
        localStorage.setItem('selectedLanguage', browserLang);
        store._translate.use(browserLang);

        console.log(`🌍 Language reset to browser default: ${browserLang}`);

        // Redirection vers la page de login
        store._router.navigate(['/auth/login']);
      },

      loginAsAdmin: async () => {
        await store._authService.loginAsAdmin();
      },

      hasAdminRole: () => {
        return store._authService.hasAdminRole();
      },

      registerAuthFeatureStore: async (
        email: string,
        password: string,
        confirmPassword: string,
        languageCode?: string
      ) => {
        try {
          if (!email || !password || !confirmPassword) {
            store._snackbar.open(
              'Enter an email and password + confirm password.',
              'Close',
              {
                verticalPosition: 'top',
                horizontalPosition: 'right',
              },
            );
            return;
          }

          if (password !== confirmPassword) {
            store._snackbar.open(
              'Passwords do not match.',
              'Close',
              {
                verticalPosition: 'top',
                horizontalPosition: 'right',
              },
            );
            return;
          }

          // Utilise la langue passée en paramètre, sinon fallback navigateur, sinon 'en'
          const browserLang = store._translate.getBrowserLang() || 'en';
          const supportedLangs = availableLanguages;
          const lang = languageCode && supportedLangs.includes(languageCode) ? languageCode : (supportedLangs.includes(browserLang) ? browserLang : 'en');

          const response = await store._authService.registerIamAuth(email, password, confirmPassword, lang);

          console.log('✅ Registration successful:', { email, response });

          store._snackbar.open('Registration done', 'Close', {
            verticalPosition: 'top',
            horizontalPosition: 'right',
          });

          store._router.navigate(['/auth/login']);

          return response;

        } catch (error) {
          console.error('❌ [AuthStore] Registration error caught:', {
            error,
            message: error instanceof Error ? error.message : 'Unknown error'
          });

          store._snackbar.open(
            'Invalid email, password or confirm password',
            'Close',
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );
          console.error('[AuthStore] Full error object:', error);
          // Optional: track error
          throw error;
        }
      },

      /**
       * Met à jour l'image de profil de l'utilisateur via une URL
       * @param userId - ID de l'utilisateur
       * @param photoUrl - Nouvelle URL de l'image
       */
      updateUserProfileImage: async (userId: string, photoUrl: string) => {
        try {
          // const currentUser = store._authService.userSignal();
          const currentUser = await store._authService.fetchUser();
          if (!currentUser) {
            store._snackbar.open('Utilisateur non connecté', 'Close', {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            });
            return;
          }

          // Construction dynamique de l'URL backend
          const environment = inject(ENVIRONMENT_TOKEN) as Environment;
          const apiBaseUrl = environment.API_BACKEND_URL?.replace(/\/$/, '');
          const apiPrefix = environment.API_BACKEND_PREFIX?.replace(
            /^\//,
            '',
          ).replace(/\/$/, '');
          const userUrl = `${apiBaseUrl}/${apiPrefix}/users/${userId}`;

          // Appeler l'API pour mettre à jour l'utilisateur
          await firstValueFrom(
            store._httpClient.put<{ id: string; photoUrl: string }>(userUrl, {
              photoUrl: photoUrl,
            }),
          );

          // Mettre à jour l'utilisateur local avec la nouvelle image
          const updatedUserData = {
            ...currentUser,
            photoUrl: photoUrl,
          };

          // Mettre à jour le store avec les nouvelles données
          patchState(store, {
            user: updatedUserData,
          });

          // Mettre à jour le service d'authentification
          store._authService.updateUserData(updatedUserData);

          store._snackbar.open(
            'Image de profil mise à jour avec succès',
            'Close',
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );

          return updatedUserData;
        } catch (error) {
          console.error(
            "Erreur lors de la mise à jour de l'image de profil:",
            error,
          );
          store._snackbar.open(
            "Erreur lors de la mise à jour de l'image de profil",
            'Close',
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );
          throw error;
        }
      },

      /**
       * Upload et met à jour l'image de profil de l'utilisateur
       * @param file - Fichier image à uploader
       * @param userId - ID de l'utilisateur
       */
      uploadAndUpdateProfileImage: async (file: File, userId: string) => {
        try {
          const currentUser = store._authService.userSignal();
          if (!currentUser) {
            store._snackbar.open('Utilisateur non connecté', 'Close', {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            });
            return;
          }

          // Construction dynamique de l'URL backend
          const environment = inject(ENVIRONMENT_TOKEN) as Environment;
          const apiBaseUrl = environment.API_BACKEND_URL?.replace(/\/$/, '');
          const apiPrefix = environment.API_BACKEND_PREFIX?.replace(
            /^\//,
            '',
          ).replace(/\/$/, '');
          const uploadUrl = `${apiBaseUrl}/${apiPrefix}/upload/avatar`;
          const userUrl = `${apiBaseUrl}/${apiPrefix}/users/${userId}`;

          // 1. Upload l'image via l'endpoint avatar
          const formData = new FormData();
          formData.append('avatar', file);
          formData.append('uploadedById', userId);
          formData.append('profileUserId', userId);

          const uploadResponse = await firstValueFrom(
            store._httpClient.post<{
              data: { storageUrl: string; id: string };
            }>(uploadUrl, formData),
          );

          const newPhotoUrl = uploadResponse.data.storageUrl;

          // 2. Mettre à jour l'utilisateur avec la nouvelle URL
          await firstValueFrom(
            store._httpClient.put<{ id: string; photoUrl: string }>(userUrl, {
              photoUrl: newPhotoUrl,
            }),
          );

          // 3. Mettre à jour l'état local
          const updatedUserData = {
            ...currentUser,
            photoUrl: newPhotoUrl,
          };

          patchState(store, {
            user: updatedUserData,
          });

          store._authService.updateUserData(updatedUserData);

          store._snackbar.open(
            'Image de profil uploadée et mise à jour avec succès',
            'Close',
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );

          return updatedUserData;
        } catch (error) {
          console.error("Erreur lors de l'upload de l'image de profil:", error);
          store._snackbar.open(
            "Erreur lors de l'upload de l'image de profil",
            'Close',
            {
              verticalPosition: 'top',
              horizontalPosition: 'right',
            },
          );
          throw error;
        }
      },

      /**
       * Rafraîchit les données de l'utilisateur depuis le serveur
       */
      refreshUserData: async () => {
        try {
          const updatedUser = await store._authService.fetchUser();

          // Récupérer tous les IDs d'organisations liées à l'utilisateur
          const organizations =
            (await store._authService.fetchUserOrganizationsIamAuth(
              updatedUser?.id,
              updatedUser ?? undefined,
            )) ?? [];
          const orgId =
            updatedUser && organizations.length > 0
              ? organizations.map((org: Organization) => org.id)
              : undefined;
          if (updatedUser) {
            patchState(store, {
              user: updatedUser,
              orgId,
            });
          }
        } catch (error) {
          console.error(
            'Erreur lors du rafraîchissement des données utilisateur:',
            error,
          );
        }
      },
    })),
  );
}
