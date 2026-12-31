import { createAppConfig } from '@fe/bootstrap';
import { appRoutes } from './app.routes';
import { APP_MENU_ITEMS } from './data/menu-items';

export const appConfig = createAppConfig(appRoutes, () => APP_MENU_ITEMS);
