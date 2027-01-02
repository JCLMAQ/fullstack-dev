import {
  apply,
  disabled,
  required,
  schema,
  validate,
} from '@angular/forms/signals';
import type { PersonalInfo } from '../models/personal-info';
const passwordSchema = schema<{ password: string; confirmPassword: string }>(
  (path) => {
    required(path.password, { message: 'signalFormError.passwordRequired' });
    required(path.confirmPassword, {
      message: 'signalFormError.confirmPasswordRequired',
    });
    validate(path, ({ valueOf }) => {
      const password = valueOf(path.password);
      const confirmPassword = valueOf(path.confirmPassword);

      if (password && confirmPassword && password !== confirmPassword) {
        return {
          kind: 'passwordsMismatch',
          message: 'signalFormError.passwordMatch',
        };
      }

      return null;
    });
  },
);

export const personalSchema = schema<PersonalInfo>((path) => {
  required(path.firstName, { message: 'signalFormError.required' });
  required(path.lastName, { message: 'signalFormError.required' });
  required(path.dateOfBirth, { message: 'signalFormError.required' });

  validate(path.dateOfBirth, ({ value }) => {
    const years = new Date().getFullYear() - value().getFullYear();
    if (years < 18) {
      return {
        message: 'signalFormError.minAge',
        kind: 'minAge',
      };
    }

    return null;
  });

  apply(path, passwordSchema);

  required(path.emergencyContactName, {
    message: 'signalFormError.required',
    when: ({ valueOf }) => valueOf(path.hasEmergencyContact),
  });
  required(path.emergencyContactPhone, {
    message: 'signalFormError.required',
    when: ({ valueOf }) => valueOf(path.hasEmergencyContact),
  });
  disabled(
    path.emergencyContactName,
    ({ valueOf }) => !valueOf(path.hasEmergencyContact),
  );
  disabled(
    path.emergencyContactPhone,
    ({ valueOf }) => !valueOf(path.hasEmergencyContact),
  );
});
