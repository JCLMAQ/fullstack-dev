import { InjectionToken, Signal } from '@angular/core';
import { MenuItems } from '@fe/models';

export const MENU_ITEMS_TOKEN = new InjectionToken<
  MenuItems[] | Signal<MenuItems[]>
>('MENU_ITEMS');
export const ADMIN_LAYOUT = new InjectionToken<boolean>('ADMIN_LAYOUT', {
  factory: () => false,
});
