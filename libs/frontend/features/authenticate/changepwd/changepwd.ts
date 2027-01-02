import { passwordValidation } from './password-validation.schema';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { MatCard } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { ChangePwdService } from '@fe/auth';
import { MatFormFieldStatusDirective } from '@fe/directives';
import { FieldError, PasswordMatch, PasswordStrength } from '@fe/signalform-utilities';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';

export type ChangePasswordModel = {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
};

@Component({
  selector: 'lib-changepwd',
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatCard,
    MatIconModule,
    MatProgressSpinnerModule,
    FormField,
    FieldError,
    PasswordStrength,
    PasswordMatch,
    TranslatePipe,
    MatFormFieldStatusDirective
  ],
  templateUrl: './changepwd.html',
  styleUrl: './changepwd.scss',
})
export class Changepwd {
  private readonly router = inject(Router);
  private readonly changePwdService = inject(ChangePwdService);
  private readonly appStore = inject(AppStore);

  protected readonly hideOldPassword = signal(true);
  protected readonly hideNewPassword = signal(true);
  protected readonly hideConfirmPassword = signal(true);
  protected readonly isSubmitting = signal(false);

  protected readonly changePasswordData = signal<ChangePasswordModel>({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Schéma avec validation asynchrone de l'ancien mot de passe
  // Schéma étendu avec validation asynchrone
  protected readonly changepwdForm = form(
    this.changePasswordData,
    passwordValidation(this.changePwdService, () => this.appStore.user())
  );

  // État de validation calculé
  protected readonly isValidating = computed(() =>
    this.changepwdForm.oldPassword().pending()
  );

  protected async changePwd(): Promise<void> {
    const formState = this.changepwdForm();
    if (!formState.valid()) {
      formState.markAsTouched();
      return;
    }

    // Vérifier si une validation async est en cours
    if (this.changepwdForm.oldPassword().pending()) {
      console.log('⏳ Validation en cours, veuillez patienter...');
      return;
    }

    const formValue = formState.value();
      await (this.changePwdService as ChangePwdService).changePassword(
        formValue.oldPassword,
        formValue.newPassword,
        formValue.confirmPassword
      );
      // this.resetForm();
      // this.backhome() ;
  }

  cancel(): void {
    this.backhome();
  }

  resetForm(): void {
    this.changePasswordData.set({
      oldPassword: '',
      newPassword: '',
      confirmPassword: '',
    })
    this.changepwdForm().reset();
  }
  protected backhome(): void {
    this.router.navigate(['pages/home']);
  }
}

