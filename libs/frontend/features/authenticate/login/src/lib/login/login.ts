import { Component, inject, input, isDevMode, signal } from '@angular/core';
import { loginDefaults } from './login-defaults';
// import { FormsModule } from '@angular/forms';
import { minLength, email, form, FormField, required, schema, submit } from '@angular/forms/signals';
import { MatCard } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { Router } from '@angular/router';
import { MatFormFieldStatusDirective } from '@fe/directives';
import { FieldError } from '@fe/signalform-utilities';
import { AppStore } from '@fe/stores';
import { TranslatePipe } from '@ngx-translate/core';
interface LoginUser {
  email: string;
  password: string;
}

export function isLocalLoginHost(host: string) {
  return ['localhost', '127.0.0.1', '[::1]', 'dev.localhost', 'admin.dev.localhost'].includes(host);
}

const loginUserSchema = schema<LoginUser>((path) => {
  required(path.password, { message: 'signalFormError.passwordRequired' });
  minLength(path.password, 10);
  required(path.email, { message: 'LOGIN.emailRequired' });
  email(path.email, { message: 'LOGIN.invalidEmail' });
});

@Component({
  selector: 'lib-login',
  imports: [
    MatFormFieldModule,
    MatInput,
    MatIcon,
    MatButtonModule,
    MatCard,
    FormField,
    TranslatePipe,
    FieldError,
    MatFormFieldStatusDirective
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  readonly embedded = input(false);

  appStore = inject(AppStore);
  router = inject(Router);

  loginUser = signal<LoginUser>(
    isDevMode() && typeof location !== 'undefined' && isLocalLoginHost(location.hostname)
      ? { ...loginDefaults }
      : { email: '', password: '' },
  );
  userLoginForm = form(this.loginUser, loginUserSchema);

  hidePassword = signal(true);

submitForm() {
  submit(this.userLoginForm, async (form) => {
    const email = form.email().value() ;
    const password = form.password().value();
    try {
      await this.login(email, password);
      return undefined;
    } catch (e) {
      console.error('Erreur lors du login:', e);
      return [
        { kind: 'server', message: 'Network error. Please try again.' }
      ];
    }
  });
}

  async login(email: string, password: string) {
    await this.appStore['login'](email, password);
  }

  register() {
    this.router.navigate(['auth/register']);
  }
  forgotPassword() {
    this.router.navigate(['auth/forgotpwd']);
  }


  cancel() {
    this.router.navigate([this.embedded() ? '/' : '/pages/home']);
  }
}
