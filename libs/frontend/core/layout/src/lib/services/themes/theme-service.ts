import { computed, DestroyRef, inject, effect, Injectable, signal } from '@angular/core';

import { Subject } from 'rxjs';

export interface ThemePreferences extends ThemeColors {
  mode: lightDarkTheme['name'];
}

export interface ThemeColors {
  color: string;
  light: EasyTheme;
  dark: EasyTheme;
}

export interface lightDarkTheme {
  name: 'light' | 'dark' | 'system';
  icon: string;
}

export interface ColorTheme {
  id: string;
  primary: string;
}

export interface EasyTheme {
  baseId: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  ripple: string;
  background: string;
  error: string;
}

export const colorKeys = ['primary', 'primaryLight', 'ripple', 'primaryDark', 'background', 'error'] as const;
export type ColorKey = typeof colorKeys[number];
export const validColor = /^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i;

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private lightDarkTheme = signal<'light' | 'dark' | 'system'>('system');

  private readonly STORAGE_LIGHT_DARK_KEY = 'theme.lightDark';
  private readonly STORAGE_COLOR_KEY = 'theme.color';

  private themesApp: lightDarkTheme[] = [
    { name: 'light', icon: 'light_mode' },
    { name: 'dark', icon: 'dark_mode' },
    { name: 'system', icon: 'desktop_windows' },
  ];

  selectedLightDarkTheme = computed(() =>
    this.themesApp.find((t) => t.name === this.lightDarkTheme()),
  );

  getLightDarkThemes() {
    return this.themesApp;
  }

  setLightDarkTheme(themesApp: 'light' | 'dark' | 'system') {
    this.lightDarkTheme.set(themesApp);
    this.notifyChange();
  }

  switchLightDarkTheme() {
    const next = { light: 'dark', dark: 'system', system: 'light' } as const;
    this.setLightDarkTheme(next[this.lightDarkTheme()]);
  }

  // Custom Color theme code
  private readonly themesColor: ColorTheme[] = [
    {
      id: 'blue',
      primary: '#1976D2',
    },
    { id: 'green', primary: '#00796B' },
    { id: 'orange', primary: '#E65100' },
    { id: 'purple', primary: '#6200EE' },
    { id: 'red', primary: '#C2185B' },
  ];

  readonly definedThemes = this.themesColor;

  // Material roles from the corresponding light-dark() pairs in the base themes.
  private readonly presets: Record<string, Record<'light' | 'dark', EasyTheme>> = {
    blue: {
      light: {
        baseId: 'blue', primary: '#005faf', primaryLight: '#d4e3ff',
        primaryDark: '#181c21', background: '#f9f9ff',
        ripple: '#005faf1e', error: '#ba1a1a',
      },
      dark: {
        baseId: 'blue', primary: '#a5c8ff', primaryLight: '#004786',
        primaryDark: '#e0e2ea', background: '#101319',
        ripple: '#a5c8ff1e', error: '#ffb4ab',
      },
    },
    green: {
      light: {
        baseId: 'green', primary: '#006b5e', primaryLight: '#97f3e2',
        primaryDark: '#181d1b', background: '#f6faf8',
        ripple: '#006b5e1e', error: '#ba1a1a',
      },
      dark: {
        baseId: 'green', primary: '#7ad7c6', primaryLight: '#005047',
        primaryDark: '#dfe3e1', background: '#101413',
        ripple: '#7ad7c61e', error: '#ffb4ab',
      },
    },
    orange: {
      light: {
        baseId: 'orange', primary: '#a83900', primaryLight: '#ffdbcf',
        primaryDark: '#271813', background: '#fff8f6',
        ripple: '#a839001e', error: '#ba1a1a',
      },
      dark: {
        baseId: 'orange', primary: '#ffb59a', primaryLight: '#802a00',
        primaryDark: '#f9ddd3', background: '#1d100b',
        ripple: '#ffb59a1e', error: '#ffb4ab',
      },
    },
    purple: {
      light: {
        baseId: 'purple', primary: '#6d23f9', primaryLight: '#e8ddff',
        primaryDark: '#1d1a25', background: '#fdf7ff',
        ripple: '#6d23f91e', error: '#ba1a1a',
      },
      dark: {
        baseId: 'purple', primary: '#cfbdff', primaryLight: '#5300cd',
        primaryDark: '#e7e0f0', background: '#15121c',
        ripple: '#cfbdff1e', error: '#ffb4ab',
      },
    },
    red: {
      light: {
        baseId: 'red', primary: '#c00100', primaryLight: '#ffdad4',
        primaryDark: '#1e1b1a', background: '#fff8f6',
        ripple: '#c001001e', error: '#ba1a1a',
      },
      dark: {
        baseId: 'red', primary: '#ffb4a8', primaryLight: '#930100',
        primaryDark: '#e8e1df', background: '#151312',
        ripple: '#ffb4a81e', error: '#ffb4ab',
      },
    },
  };

  private readonly prefersDark = signal(
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  private readonly mode = computed(() => this.lightDarkTheme() === 'system'
    ? (this.prefersDark() ? 'dark' : 'light')
    : this.lightDarkTheme() === 'dark' ? 'dark' : 'light');

  private normalizePalette(mode: 'light' | 'dark', saved?: EasyTheme): EasyTheme {
    const fallback = this.presets['blue'][mode];
    if (!saved || !colorKeys.every(key => typeof saved[key] === 'string' && validColor.test(saved[key]))) {
      return fallback;
    }
    const base = this.definedThemes.find(theme => theme.id === saved.baseId);
    const palette = { ...fallback, baseId: base?.id ?? fallback.baseId };
    for (const key of colorKeys) palette[key] = saved[key];
    return palette;
  }

  private readonly palettes = signal({ ...this.presets['blue'] });
  private signedIn = false;
  private readonly changes = new Subject<ThemePreferences>();
  readonly changes$ = this.changes.asObservable();

  private notifyChange() {
    if (this.signedIn) {
      this.changes.next({
        mode: this.lightDarkTheme(),
        color: this.currentColorTheme().id,
        ...this.palettes(),
      });
    }
  }

  restorePreferences(signedIn: boolean, saved?: ThemePreferences | null) {
    this.signedIn = signedIn;
    if (!signedIn) {
      try {
        saved = {
          mode: localStorage.getItem(this.STORAGE_LIGHT_DARK_KEY) as ThemePreferences['mode'],
          color: localStorage.getItem(this.STORAGE_COLOR_KEY) ?? 'blue',
          light: JSON.parse(localStorage.getItem('theme.easy.light') ?? 'null'),
          dark: JSON.parse(localStorage.getItem('theme.easy.dark') ?? 'null'),
        };
      } catch {
        // Storage may be unavailable.
      }
    }
    this.lightDarkTheme.set(saved && this.themesApp.some(t => t.name === saved.mode) ? saved.mode : 'system');
    this.palettes.set({
      light: this.normalizePalette('light', saved?.light),
      dark: this.normalizePalette('dark', saved?.dark),
    });
    this.selectColor(saved?.color ?? 'blue');
  }

  readonly palette = computed(() => this.palettes()[this.mode()]);

  applyTheme(theme: ColorTheme) {
    const preset = this.presets[theme.id];
    if (preset) this.savePalette(preset[this.mode()]);
  }

  setColor(key: ColorKey, value: string) {
    if (validColor.test(value)) this.savePalette({ ...this.palette(), [key]: value });
  }

  private savePalette(theme: EasyTheme) {
    const mode = this.mode();
    this.palettes.update(palettes => ({ ...palettes, [mode]: theme }));
    this.setColorTheme('easy');
    if (this.signedIn) return;
    try {
      localStorage.setItem('theme.easy.' + mode, JSON.stringify(theme));
    } catch {
      // Keep the palette in memory.
    }
  }

  constructor() {
    this.restorePreferences(false);

    effect(() => {
      const lightDarkTheme = this.lightDarkTheme();
      const colorScheme =
        lightDarkTheme === 'system' ? 'light dark' : lightDarkTheme;
      document.body.style.setProperty('color-scheme', colorScheme);

      document.documentElement.classList.toggle('dark', this.mode() === 'dark');

      if (!this.signedIn && typeof window !== 'undefined') {
        try {
          localStorage.setItem(this.STORAGE_LIGHT_DARK_KEY, lightDarkTheme);
        } catch {
          // Storage may be unavailable. The theme remains usable in memory.
        }
      }

    });

    // Écouter les changements de préférence système
    if (typeof window !== 'undefined') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleMediaChange = () => this.prefersDark.set(mediaQuery.matches);
      mediaQuery.addEventListener('change', handleMediaChange);
      inject(DestroyRef).onDestroy(() => mediaQuery.removeEventListener('change', handleMediaChange));
    }
  }

  currentColorTheme = signal<ColorTheme>(this.themesColor[0]);

  readonly menuThemes = computed(() =>
    this.themesColor.map(({ id }) => ({
      id,
      primary: this.presets[id][this.mode()].primary,
    })),
  );

  setColorTheme(themeId: string): void {
    this.selectColor(themeId);
    this.notifyChange();
  }

  private selectColor(themeId: string): void {
    if (themeId === 'easy') {
      this.currentColorTheme.set({ id: 'easy', primary: this.palette().primary });
      return;
    }
    const theme = this.themesColor.find((t) => t.id === themeId);
    this.currentColorTheme.set(theme ?? this.themesColor[0]);
  }

  readonly companyColors = signal<ThemeColors | null>(null);

  colorsFor(id: string): ThemeColors {
    return { color: id, ...(id === 'easy' ? this.palettes() : this.presets[id]) };
  }

  updateThemeClass = effect(() => {
    const company = this.companyColors();
    const theme = company ? { id: company.color } : this.currentColorTheme();
    document.body.classList.remove(
      ...this.themesColor.map((t) => `${t.id}-theme`),
    );
    const easy = theme.id === 'easy';
    const palette = company ? this.normalizePalette(this.mode(), company[this.mode()]) : this.palette();
    const base = this.presets[palette.baseId][this.mode()];
    const customized = easy && colorKeys.some(key => palette[key] !== base[key]);
    document.body.classList.toggle('easy-theme', customized);
    document.body.classList.add(`${easy ? palette.baseId : theme.id}-theme`);
    for (const key of colorKeys) {
      const property = '--easy-' + key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
      if (easy) document.body.style.setProperty(property, palette[key]);
      else document.body.style.removeProperty(property);
    }
    if (!company && !this.signedIn && typeof window !== 'undefined') {
      try {
        localStorage.setItem(this.STORAGE_COLOR_KEY, theme.id);
      } catch {
        // Storage may be unavailable. The theme remains usable in memory.
      }
    }
  });
}
