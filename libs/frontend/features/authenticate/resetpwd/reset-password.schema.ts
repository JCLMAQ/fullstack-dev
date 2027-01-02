import { apply, schema } from '@angular/forms/signals';
import { passwordWithConfirmSchema } from '@fe/signalform-utilities';

export interface ResetPasswordCredentials {
  password: string;
  confirmPassword: string;
}

export const resetPasswordSchema = schema<ResetPasswordCredentials>((path) => {
  apply(path, passwordWithConfirmSchema);
});
