import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { AppStore } from '@fe/stores';
import { layoutTestProviders } from '../../../layout-test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Header } from './header';

describe('Header', () => {
  const user = signal<{ Role?: readonly string[]; Roles?: readonly string[] } | undefined>(undefined);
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

  it('opens Easy Material Theming from the color menu', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', { theme: { presets: { blue: 'Bleu' } } });
    translate.use('fr');
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const menu = await loader.getHarness(MatMenuHarness.with({ selector: '[aria-label="theme.colors"]' }));
    await menu.open();
    expect(await menu.getItems({ text: 'Bleu' })).toHaveLength(1);
    const [editor] = await menu.getItems({ text: /Easy Material Theming/ });
    await editor.click();
    expect(document.querySelector('lib-theme-selector .presets button')?.textContent?.trim()).toBe('Bleu');
    expect(document.querySelectorAll('lib-theme-selector .trigger')).toHaveLength(6);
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
