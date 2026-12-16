import { Route } from '@angular/router';
import { Changepwd } from './changepwd/changepwd';
import { Forgotpwd } from './forgotpwd/forgotpwd';
import { Login } from '@fe/login';
import { Register } from '@fe/register';
import { Resetpwd } from './resetpwd/resetpwd';

export const authScreenRoutes: Route[] = [
  { path: '', component: Login },
  { path: 'login', component: Login },
  { path: 'register', component: Register },
  { path: 'forgotpwd', component: Forgotpwd },
  { path: 'resetpwd', component: Resetpwd },
  { path: 'changepwd', component: Changepwd },
];
