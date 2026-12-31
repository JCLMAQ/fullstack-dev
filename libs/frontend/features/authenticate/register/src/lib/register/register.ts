
import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { apply, ChildFieldContext, debounce, email as emailValidator, form, FormField, required, schema, submit, validateAsync } from '@angular/forms/signals';
import { MatCard } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { IAM_AUTH_TOKEN } from '@fe/auth';
import { FieldError, passwordDifferentFromEmail, PasswordMatch, PasswordStrength, registrationPasswordSchema } from '@fe/signalform-utilities';
import { TranslatePipe } from '@ngx-translate/core';

// Register Credentials model
export interface RegisterFormModel {
  email: string;
  password: string;
  confirmPassword: string;
}

@Component({
  selector: 'lib-register',
  imports: [
    MatFormFieldModule,
    MatInput,
    MatIcon,
    MatButtonModule,
    MatCard,
    FormField,
    FieldError,
    PasswordStrength,
    PasswordMatch,
    TranslatePipe,
  ],
  templateUrl: './register.html',
  styleUrl: './register.scss'
})
export class Register {

  readonly embedded = input(false);
  _authService = inject(IAM_AUTH_TOKEN);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);

  // Signal d'état UI
  hidePassword = signal(true);
  hideConfirmPassword = signal(true);
  registrationFailed = signal(false);

  // Signal Forms: état du modèle
  registerCredentials = signal<RegisterFormModel>({
    email: '',
    password: '',
    confirmPassword: ''
  });

  // Schéma de validation avec accès au service
  private registerSchema = schema<RegisterFormModel>((path) => {
    required(path.email, { message: 'REGISTER.emailRequired' });
    emailValidator(path.email, { message: 'REGISTER.emailInvalid' });

    // Validation: le mot de passe ne doit pas être identique à l'email
    apply(path, passwordDifferentFromEmail);

    apply(path, registrationPasswordSchema);

    debounce(path.email, 500); // 0.5 seconde de debounce avant validation asynchrone

    validateAsync(path.email, {
      params: (email: ChildFieldContext<string>) => email.value(),
      factory: (params) => resource({
        params,
        loader: ({ params: email }) => this._authService.emailCheck(email),
      }),
        onSuccess: (isRegistered: boolean) =>
          isRegistered
            ? {
                kind: 'email-already-registered',
                message: 'REGISTER.emailAlreadyRegistered'
              }
            : undefined,
        onError: (error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return undefined;
          }

          if (error instanceof HttpErrorResponse && error.status === 0) {
            const progressEvent = error.error as ProgressEvent | null;
            if (progressEvent?.type === 'abort') {
              return undefined;
            }
          }

          return {
            kind: 'email-check-failed',
            message: 'REGISTER.emailCheckFailed'
          };
        }
    });
  });

  // Signal Form avec schéma de validation
  // registerForm = form(this.registerCredentials, this.registerSchema);
  registerForm = form<RegisterFormModel>(this.registerCredentials, this.registerSchema);

  constructor() {
    this.loadDraft();

    // Sauvegarde automatique du brouillon quand l'email change
    effect(() => {
      const email = this.registerForm.email().value();
      if (email.length > 0) {
        untracked(() => this.saveDraft());
      }
    });
  }

  submitForm() {
    return submit(this.registerForm, async (form) => {
      this.registrationFailed.set(false);
      const { email, password, confirmPassword } = form().value();
      const result = await this._authService
        .registerIamAuth(email, password, confirmPassword)
        .catch(() => undefined);

      if (!result?.success) {
        this.registrationFailed.set(true);
        return;
      }

      localStorage.removeItem('register-draft');
      this.snackBar.open(result.message, undefined, { duration: 5000 });
      await this.router.navigate([this.embedded() ? '/' : '/auth/login']);
    });
  }

  login() {
    this.router.navigate(['auth/login']);
  }

  cancel() {
    this.router.navigate([this.embedded() ? '/' : '/pages/home']);
  }

  resetForm() {
    this.registrationFailed.set(false);
    // Réinitialise tous les champs du formulaire d'un coup
    this.registerCredentials.set({
      email: '',
      password: '',
      confirmPassword: ''
    });
    this.registerForm.email().reset();
    this.registerForm.password().reset();
    this.registerForm.confirmPassword().reset();
    localStorage.removeItem('register-draft');
  }

  // Sauvegarde automatique du brouillon avec Signal Forms
  private saveDraft() {
    const email = this.registerForm.email().value();
    if (email.length > 0) {
      const draft = {
        email,
        timestamp: new Date().toISOString()
      };
      localStorage.setItem('register-draft', JSON.stringify(draft));
    }
  }

  // Charger le brouillon sauvegardé
  private loadDraft() {
    const saved = localStorage.getItem('register-draft');
    if (saved) {
      try {
        const draft = JSON.parse(saved);
        if (draft.email) {
          this.registerCredentials.update(u => ({ ...u, email: draft.email }));
        }
      } catch (error) {
        console.warn('Could not load draft:', error);
      }
    }
  }
}
