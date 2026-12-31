import { HttpTestingController } from '@angular/common/http/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { AppStore } from '@fe/stores';
import { layoutTestProviders } from '../../../layout-test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Header } from './header';

describe('Header', () => {
  const user = signal<{ id?: string; Role?: readonly string[]; Roles?: readonly string[] } | undefined>(undefined);
  let component: Header;
  let fixture: ComponentFixture<Header>;

  beforeEach(async () => {
    user.set(undefined);
    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        ...layoutTestProviders,
        { provide: AppStore, useValue: { user, selectedLanguage: signal('fr') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Header);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps distinct label colors and marks only the active theme', async () => {
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const menu = await loader.getHarness(MatMenuHarness.with({ selector: '[aria-label="theme.colors"]' }));
    await menu.open();
    const labels = () => Array.from(document.querySelectorAll<HTMLElement>('.theme-menu-item'));
    const colors = labels().map(label => label.style.color);
    expect(new Set(colors).size).toBe(5);
    const [red] = await menu.getItems({ text: 'theme.presets.red' });
    await red.click();
    await menu.open();
    expect(labels().map(label => label.style.color)).toEqual(colors);
    const active = document.querySelectorAll('[aria-current="true"] .color-preview');
    expect(active).toHaveLength(1);
    expect(active[0].parentElement?.textContent).toContain('theme.presets.red');
  });

  it('uses the same translated title in the color menu and theme editor', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', { theme: { yourTheme: 'Votre thème', presets: { blue: 'Bleu' } } });
    translate.use('fr');
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const menu = await loader.getHarness(MatMenuHarness.with({ selector: '[aria-label="theme.colors"]' }));
    await menu.open();
    expect(await menu.getItems({ text: 'Bleu' })).toHaveLength(1);
    const [editor] = await menu.getItems({ text: /Votre thème/ });
    await editor.click();
    expect(document.querySelector('lib-theme-selector h2')?.textContent?.trim()).toBe('Votre thème');
    expect(document.querySelector('lib-theme-selector .presets button')?.textContent?.trim()).toBe('Bleu');
    expect(document.querySelectorAll('lib-theme-selector .trigger')).toHaveLength(6);
  });

  it('edits a company palette without changing the personal theme', async () => {
    const http = TestBed.inject(HttpTestingController);
    user.set({ id: 'alice' });
    fixture.detectChanges();
    http.expectOne('/api/companies/mine').flush([{ id: 'a', name: 'Acme' }]);
    http.expectOne('/api/authentication/profile/theme').flush({ theme: null });
    fixture.detectChanges();
    const url = '/api/companies/a/branding';
    http.expectOne(url).flush({ logo: null, theme: null, canEdit: true });
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const menu = await loader.getHarness(MatMenuHarness.with({ selector: '.company' }));
    await menu.open();
    const [editor] = await menu.getItems({ text: /Identité visuelle/ });
    await editor.click();
    const dialog = document.querySelector('lib-company-branding-dialog')!;
    const preset = dialog.querySelector('select')!;
    preset.value = 'red';
    preset.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const picker = dialog.querySelector<HTMLInputElement>('input[type=color]')!;
    picker.value = '#112233';
    picker.dispatchEvent(new Event('input'));
    dialog.querySelector<HTMLButtonElement>('button[mat-flat-button]')!.click();
    const put = http.expectOne({ method: 'PUT', url });
    expect(put.request.body.theme).toMatchObject({
      color: 'easy', light: { primary: '#112233' }, dark: { primary: '#ffb4a8' },
    });
    put.flush({ ...put.request.body, canEdit: true });
    fixture.detectChanges();
    expect(component.themeService.currentColorTheme().id).toBe('blue');
    expect(component.themeService.companyColors()?.light.primary).toBe('#112233');
  });

  it.each([
    [undefined, false],
    [{ Role: ['ADMIN'] }, false],
    [{ Role: ['USER', 'SUPERADMIN'] }, true],
    [{ Roles: ['SUPERADMIN'] }, true],
  ] as const)('checks the Studio link for profile %j', async (profile, visible) => {
    user.set(profile);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const menu = await loader.getHarness(MatMenuHarness.with({ selector: '.menu-button' }));
    await menu.open();
    const links = await menu.getItems({ text: /Prisma Studio/ });
    expect(links).toHaveLength(visible ? 1 : 0);
    if (visible) {
      expect(await (await links[0].host()).getAttribute('href')).toBe('/prisma-studio');
    }
  });
});
