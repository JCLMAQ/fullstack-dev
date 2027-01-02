import { resource, type ResourceLoaderParams, type Signal } from '@angular/core';
import {
  type ChildFieldContext,
  minLength,
  pattern,
  required,
  schema,
  validate,
  validateAsync,
} from '@angular/forms/signals';
import type { ChangePwdService } from '@fe/auth';
import type { ChangePasswordModel } from './changepwd';

export function passwordValidation(service: ChangePwdService, currentUser: () => unknown) {
  return schema<ChangePasswordModel>((path) => [
    // Validation de l'ancien mot de passe
    required(path.oldPassword, { message: 'signalFormError.passwordRequired' }),
    minLength(path.oldPassword, 8, {
      message: 'signalFormError.passwordMinLength',
    }),

    // Validation du nouveau mot de passe
    required(path.newPassword, { message: 'signalFormError.passwordRequired' }),
    minLength(path.newPassword, 8, {
      message: 'signalFormError.passwordMinLength',
    }),
    pattern(path.newPassword, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/, {
      message: 'signalFormError.passwordPattern',
    }),

    // Validation du mot de passe de confirmation
    required(path.confirmPassword, {
      message: 'signalFormError.confirmPasswordRequired',
    }),

    // Validation que les mots de passe correspondent
    validate(path, ({ valueOf }) => {
      const newPassword = valueOf(path.newPassword);
      const confirmPassword = valueOf(path.confirmPassword);

      if (newPassword && confirmPassword && newPassword !== confirmPassword) {
        return {
          kind: 'passwordsMismatch',
          message: 'signalFormError.passwordMismatch',
        };
      }
      return null;
    }),

    // Validation que le nouveau mot de passe est différent de l'ancien
    validate(path, ({ valueOf }) => {
      const oldPassword = valueOf(path.oldPassword);
      const newPassword = valueOf(path.newPassword);

      if (oldPassword && newPassword && oldPassword === newPassword) {
        return {
          kind: 'samePassword',
          message: 'signalFormError.newPasswordMustBeDifferent',
        };
      }
      return null;
    }),

    // Ajouter la validation asynchrone pour oldPassword
    validateAsync(path.oldPassword, {
      params: (oldPassword: ChildFieldContext<string>) => oldPassword.value(),
      factory: (params: Signal<string | undefined>) =>
        resource({
          params,
          loader: async (loaderParams: ResourceLoaderParams<string | undefined>) => {
            const password = loaderParams.params;
            const user = currentUser();
            const email =
              user && typeof user === 'object' && 'email' in user ? (user as { email?: string }).email : undefined;

            if (!password || password.length < 8 || !email) {
              return null;
            }

            return await service.verifyOldPassword(password, email);
          },
        }),
      onSuccess: (isValid: boolean | null) =>
        isValid === null || isValid
          ? undefined
          : {
              kind: 'invalid-old-password',
              message: 'signalFormError.invalidOldPassword',
            },
      onError: () => ({
        kind: 'verification-error',
        message: 'signalFormError.verificationError',
      }),
    }),
  ]);
}
