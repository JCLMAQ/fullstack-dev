import { InjectionToken, type Signal } from '@angular/core';
import type { Organization, User } from '@db/prisma/frontend';
import type { ILoginResponse, IRegisterResponse } from '@fe/models';

export interface IamAuthContract {
  readonly userSignal: Signal<User | null>;
  loginIamAuth(email: string, password: string): Promise<ILoginResponse & {
    user: User | null;
    organizations: Organization[];
  }>;
  registerIamAuth(
    email: string,
    password: string,
    confirmPassword: string,
    languageCode?: string,
  ): Promise<IRegisterResponse>;
  logout(): void;
  loginAsAdmin(): void;
  hasAdminRole(): boolean;
  fetchUser(): Promise<User | null>;
  fetchUserOrganizationsIamAuth(userId?: string, currentUser?: User): Promise<Organization[] | null>;
  updateUserData(user: User): void;
  emailCheck(email: string): Promise<boolean>;
  sendEmailForgotPwdIamAuth(email: string): Promise<{ success: boolean; message: string }>;
  resetPasswordIamAuth(
    newPassword: string,
    verifyPassword: string,
    token: string,
  ): Promise<{ success: boolean; message: string }>;
}

export const IAM_AUTH_TOKEN = new InjectionToken<IamAuthContract>('IAM_AUTH_TOKEN');
