import { inject } from '@angular/core';
import { createAppConfig } from '@fe/bootstrap';
import { PlatformAccess } from './access';
import { appRoutes } from './app.routes';

export const appConfig = createAppConfig(
  appRoutes,
  () => inject(PlatformAccess).menu,
  true,
);
