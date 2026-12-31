import { CompanyBranding } from '../../services/themes/company-branding';
import { CompanyBrandingDialog } from './company-branding-dialog';
import { BillingInbox } from '../../services/notifications/billing-inbox';
import { MatBadgeModule } from '@angular/material/badge';
import { ThemeSync } from '../../services/themes/theme-sync';
import { MatDialog } from '@angular/material/dialog';
import { ThemeSelectorComponent } from './theme-selector.component';
import { Component, computed, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav } from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { ADMIN_LAYOUT } from '@fe/tokens';
import { AppStore } from '@fe/stores';
import { UserAvatar } from '@fe/user-avatar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ResponsiveService } from '../../services/responsive/responsive-service';
import { ThemeService } from '../../services/themes/theme-service';
// import { DictionaryStore } from '../../store/dictionary/dictionary.store';

@Component({
  selector: 'lib-header',
  imports: [
    MatToolbar,
    MatBadgeModule,
    RouterLink,
    MatIcon,
    MatButtonModule,
    MatMenuModule,
    MatTooltipModule,
    MatDivider,
    // TitleCasePipe,
    TranslatePipe,
    // FlagComponent
    UserAvatar
  ],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  readonly adminLayout = inject(ADMIN_LAYOUT);

  appStore = inject(AppStore);
  readonly inbox = inject(BillingInbox);
  router = inject(Router);

  protected readonly canOpenStudio = computed(() => {
    const user = this.appStore.user();
    // Le profil IAM expose Role, le modèle Prisma expose Roles.
    const roles = user && 'Role' in user ? user.Role : user?.Roles;
    return Array.isArray(roles) && roles.includes('SUPERADMIN');
  });

  // dictionaryStore = inject(DictionaryStore);
  ngxtranslateService = inject(TranslateService);
  themeService = inject(ThemeService);
  protected readonly themeSync = inject(ThemeSync);
  responsiveService = inject(ResponsiveService);


  readonly sidenav = viewChild.required(MatSidenav);

  collapsed = this.responsiveService.isCollapsed;
  barOpen = this.responsiveService.isMenuBarOpen;

  private readonly dialog = inject(MatDialog);

  readonly brand = inject(CompanyBranding);

  editBranding() {
    this.dialog.open(CompanyBrandingDialog, { width: '460px', maxWidth: '96vw' });
  }

  openThemeSelector() {
    this.brand.personal.set(true);
    this.dialog.open(ThemeSelectorComponent, { width: '460px', maxWidth: '96vw', autoFocus: 'dialog' });
  }

  setLanguage(language: string) {
    this.appStore['switchLanguage'](language);
  }

  toggleMenu() {
    if (this.responsiveService.isMobile()) {
      this.collapsed.set(false);
      this.barOpen.update(open => !open);
      return;
    }
    if (!this.barOpen()) {
      this.barOpen.set(!this.barOpen());
    } else {
      if (!this.collapsed()) {
        this.collapsed.set(!this.collapsed());
      } else {
        this.barOpen.set(!this.barOpen());
        this.collapsed.set(!this.collapsed());
      }
    }
  }

  login() {
    this.router.navigate(['/auth/login']);
  }

  navigate(route: string) {
    console.log('Navigate to:', route);
    // Routes qui sont sous pages/
    const pageRoutes = ['picto', 'carouselpicture', 'picture', 'choice', 'file'];

    if (pageRoutes.includes(route)) {
      this.router.navigate([`/pages/${route}`]);
    } else if (route === 'file') {
      // Route spécifique pour les fichiers
      this.router.navigate(['/files']);
    } else {
      // Routes directes (comme users)
      this.router.navigate([`/${route}`]);
    }
  }

  toggleDarkMode() {
    this.themeService.switchLightDarkTheme();
  }
}
