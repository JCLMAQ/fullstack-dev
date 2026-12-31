import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Organization, User } from '@db/prisma';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom } from 'rxjs';
import { ILoginResponse } from '@fe/models';
import { TokenStorageService } from '../token-storage/token-storage-service';
import { UserFetchService } from '../user-fetch/user-fetch-service';
import { UserStorageService } from '../user-storage/user-storage-service';

/**
 * 🔐 Service de connexion
 *
 * Responsabilités :
 * - Authentification des utilisateurs
 * - Gestion du token après login
 * - Récupération et stockage du profil utilisateur
 */

// TODO: remplacer les adresse hardcodées par des constantes ou configuration
@Injectable({
  providedIn: 'root',
})
export class LoginService {

    /**
     * 🔄 REFRESH TOKEN avec endpoint IAM
     * IAM: POST /api/authentication/refresh-tokens ✅
     *
     * interface ILoginResponse {
     *   accessToken: string;
     *   refreshToken: string;
     * }
     */
    async refreshToken(refreshToken: string): Promise<ILoginResponse> {
      const apiPrefix = this.environment.API_BACKEND_PREFIX
        ?.replace(/^\//, '')
        .replace(/\/$/, '');
      const pathUrl = `${apiPrefix}/authentication/refresh-tokens`;
      console.log('🔄 Attempting refreshToken...');

        // Todo  refactor with httpResource

      const refresh$ = this.httpClient.post<ILoginResponse>(`${pathUrl}`, { refreshToken });
      const response = await firstValueFrom(refresh$);
      if (response.accessToken) {
        this.tokenStorage.setToken(response.accessToken);
        console.log('✅ New accessToken stored');
      }
      if (response.refreshToken) {
        this.tokenStorage.setRefreshToken(response.refreshToken);
        console.log('✅ New refreshToken stored');
      }
      return response;
    }
  private httpClient = inject(HttpClient);
  private tokenStorage = inject(TokenStorageService);
  private userStorage = inject(UserStorageService);
  private userFetchService = inject(UserFetchService);
  private environment = inject(ENVIRONMENT_TOKEN);

  /**
   * 🔐 LOGIN avec endpoint IAM
   * IAM: POST /api/authentication/sign-in ✅
   *
   * interface ILoginResponse {
    * accessToken: string;
    * refreshToken: string;
    }
   */
  async login(email: string, password: string): Promise<ILoginResponse & { user: User | null } & { organizations: Organization[] }> {
    const apiPrefix = this.environment.API_BACKEND_PREFIX?.replace(/^\//, '').replace(/\/$/, '');
    const pathUrl = `${apiPrefix}/authentication/sign-in`;

    console.log('🔐 Attempting login for:', email);

    const login$ = this.httpClient.post<ILoginResponse>(`${pathUrl}`, {
      email,
      password,
    });

    const loginResponse = await firstValueFrom(login$);
          console.log('✅ Login response received:', {
            hasAccessToken: !!loginResponse.accessToken,
            hasRefreshToken: !!loginResponse.refreshToken
          });

    // 1. Stocker le token
    this.tokenStorage.setToken(loginResponse.accessToken);
    this.tokenStorage.setRefreshToken(loginResponse.refreshToken);
    console.log('🔐 Token stored');

    // 2. Récupérer le profil utilisateur
    console.log('👤 Fetching user profile...');
    const userLogged = await this.userFetchService.fetchUser();

    if (!userLogged) {
      this.tokenStorage.clearToken();
      this.tokenStorage.clearRefreshToken();
      return { ...loginResponse, user: null, organizations: [] };
    }

    this.userStorage.setUser(userLogged);
    const organizations = await this.userFetchService.fetchUserOrganizations(userLogged.id, userLogged);
    return { ...loginResponse, user: userLogged, organizations: organizations ?? [] };
  }

  async checkUserCredentials(email: string, password: string): Promise<boolean> {
    const prefix = (this.environment.API_BACKEND_PREFIX ?? 'api').replace(/^\/+|\/+$/g, '');
    const url = `/${prefix ? `${prefix}/` : ''}authentication/verify-password`;

    try {
      const response = await firstValueFrom(
        this.httpClient.post<{ valid: boolean }>(url, { email, password }),
      );
      return response.valid === true;
    } catch (error) {
      console.error('❌ Error checking credentials:', error);
      return false;
    }
  }
}
