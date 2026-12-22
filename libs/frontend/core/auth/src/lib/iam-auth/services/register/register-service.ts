import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom, timeout } from 'rxjs';
import { IRegisterResponse } from '@fe/models';

/**
 * 📝 Service d'enregistrement
 *
 * Responsabilités :
 * - Enregistrement de nouveaux utilisateurs
 * - Validation des données d'inscription
 * Response: IRegisterResponse {
          success: boolean;
          message: string;
        }
 *
 *
 */
@Injectable({
  providedIn: 'root',
})
export class RegisterService {
  private httpClient = inject(HttpClient);
    // Todo  refactor with httpResource
  private environment = inject(ENVIRONMENT_TOKEN);

  /**
   * Détecte la langue du navigateur sans dépendance à TranslateService
   * pour éviter les dépendances circulaires avec les intercepteurs HTTP
   */
  private getBrowserLanguage(): string {
    if (typeof navigator !== 'undefined' && navigator.language) {
      const browserLang = navigator.language.split('-')[0]; // 'en-US' → 'en'
      const supportedLangs = ['en', 'fr', 'de', 'nl'];
      return supportedLangs.includes(browserLang) ? browserLang : 'en';
    }
    return 'en';
  }

  /**
   * 📝 REGISTER avec endpoint IAM
   * IAM: POST /api/authentication/register-extended ✅
   */
  async register(
    email: string,
    password: string,
    confirmPassword: string,
    languageCode?: string,
  ): Promise<IRegisterResponse> {
    const apiPrefix = `/${(this.environment.API_BACKEND_PREFIX ?? 'api')
      .replace(/^\/+/, '')
      .replace(/\/+$/, '')}`;
    const pathUrl = `${apiPrefix}/authentication/register-extended`;

    // Déterminer la langue: paramètre > navigateur > défaut 'en'
    const userLanguage = languageCode || this.getBrowserLanguage();

    const credentials = { email, password, verifyPassword: confirmPassword };
    const send = (body: typeof credentials & { languageCode?: string }) =>
      firstValueFrom(
        this.httpClient.post<IRegisterResponse>(pathUrl, body).pipe(
          timeout({ each: 30000, with: () => {
            throw new Error('Registration request timeout (30s)');
          }}),
        ),
      );

    try {
      return await send({ ...credentials, languageCode: userLanguage });
    } catch (error) {
      // Nest rejects an unknown optional language before creating the account.
      const messages = error instanceof HttpErrorResponse && error.status === 400
        ? error.error?.message
        : undefined;
      if (Array.isArray(messages) && messages.length === 1 &&
          messages[0] === 'Language code must exist in the database') {
        return send(credentials);
      }
      throw error;
    }
  }

    async emailCheck(email: string): Promise<boolean> {
      if (!email || typeof email !== 'string') return false;

        const apiPrefix = `/${(this.environment.API_BACKEND_PREFIX ?? 'api')
          .replace(/^\/+/, '')
          .replace(/\/+$/, '')}`;
        const pathUrl = `${apiPrefix}/authentication/email-check`;

        const payload = { email};

        console.log('📝 [RegisterService] User email check unicity (IAM):', payload);

        const emailCheck$ = this.httpClient.post<boolean>(
          `${pathUrl}`,
          payload,
        );
        const response = await firstValueFrom(emailCheck$);

        console.log('✅ [RegisterService] Email check response (IAM):', {
          response,
          type: typeof response,
          isBoolean: typeof response === 'boolean',
          truthyValue: !!response
        });

        return response;

    }
}
