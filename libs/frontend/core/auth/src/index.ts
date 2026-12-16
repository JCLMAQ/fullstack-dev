

// Guards
export * from './lib/guards/auth.guard';

export { AuthInterceptor } from './lib/interceptors/auth.interceptor';

// IAM Auth exports
export * from './lib/iam-auth/iam-auth';
export * from './lib/iam-auth/iam-auth.interceptor';
export * from './lib/iam-auth/iam-auth.interceptor-fn';
export * from './lib/iam-auth/services/changepwd/changepwd-service';
export * from './lib/iam-auth/services/login/login-service';
export * from './lib/iam-auth/services/register/register-service';
export * from './lib/iam-auth/services/token-storage/token-storage-service';
export * from './lib/iam-auth/services/user-fetch/user-fetch-service';
export * from './lib/iam-auth/services/user-profile/user-profile-service';
export * from './lib/iam-auth/services/user-storage/user-storage-service';

export * from './lib/iam-auth/services/logout/logout-service';

export { IAM_AUTH_TOKEN } from '@fe/tokens';
export type {
  IChangePwdResponse,
  ICurrentUser,
  IForgotEmailResponse,
  IJwt,
  ILoginResponse,
  IRegisterResponse,
  IUserLogged,
  IUserRegister,
} from '@fe/models';
