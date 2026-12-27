import { computed, DestroyRef, inject, effect, Injectable, signal } from '@angular/core';

export interface lightDarkTheme {
  name: 'light' | 'dark' | 'system';
  icon: string;
}

export interface ColorTheme {
  id: string;
  primary: string;
  displayName: string;
}

export interface EasyTheme {
  name: string;
  dark?: boolean;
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
  }

  switchLightDarkTheme() {
    const currentTheme = this.lightDarkTheme();
    console.log(`🔄 Basculement du thème depuis: ${currentTheme}`);
    if (currentTheme === 'light') {
      this.lightDarkTheme.set('dark');
      console.log('➡️ Nouveau thème: dark');
    } else if (currentTheme === 'dark') {
      this.lightDarkTheme.set('system');
      console.log('➡️ Nouveau thème: system');
    } else {
      this.lightDarkTheme.set('light');
      console.log('➡️ Nouveau thème: light');
    }
  }

  readonly definedThemes: EasyTheme[] = [
    {
      name: 'Teal',
      background: '#fbfcfe',
      primary: '#046e8f',
      primaryLight: '#dce3e9',
      ripple: '#005cbb1e',
      primaryDark: '#000000',
      error: '#ba1a1a',
    },
    {
      name: 'Blue',
      background: '#fbfcfe',
      primary: '#073763',
      primaryLight: '#E6EBEF',
      ripple: '#0737631e',
      primaryDark: '#000000',
      error: '#ba1a1a',
    },
    {
      name: 'Rose',
      background: '#fbfcfe',
      primary: '#7d1135',
      primaryLight: '#f2e7ea',
      ripple: '#7d11351e',
      primaryDark: '#000000',
      error: '#ba1a1a',
    },
    {
      name: 'Dark Teal',
      dark: true,
      background: '#01212A',
      primary: '#06A7D9',
      primaryLight: '#023747',
      ripple: '#81B6C71e',
      primaryDark: '#a6cbd7',
      error: '#f09494',
    },
  ];

  private readonly prefersDark = signal(
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  private readonly mode = computed(() => this.lightDarkTheme() === 'system'
    ? (this.prefersDark() ? 'dark' : 'light')
    : this.lightDarkTheme() === 'dark' ? 'dark' : 'light');

  private readPalette(fallback: EasyTheme): EasyTheme {
    try {
      const saved = JSON.parse(localStorage.getItem(fallback.dark ? 'theme.easy.dark' : 'theme.easy.light') ?? 'null');
      if (saved && colorKeys.every(key => typeof saved[key] === 'string' && validColor.test(saved[key]))) {
        const palette = { ...fallback };
        for (const key of colorKeys) palette[key] = saved[key];
        return palette;
      }
    } catch {
      // Invalid or unavailable browser storage.
    }
    return fallback;
  }

  private readonly palettes = signal({
    light: this.readPalette(this.definedThemes[0]),
    dark: this.readPalette(this.definedThemes[3]),
  });
  readonly palette = computed(() => this.palettes()[this.mode()]);

  applyTheme(theme: EasyTheme) {
    this.setLightDarkTheme(theme.dark ? 'dark' : 'light');
    this.savePalette(theme);
  }

  setColor(key: ColorKey, value: string) {
    if (validColor.test(value)) this.savePalette({ ...this.palette(), [key]: value });
  }

  private savePalette(theme: EasyTheme) {
    const mode = this.mode();
    this.palettes.update(palettes => ({ ...palettes, [mode]: theme }));
    this.setColorTheme('easy');
    try {
      localStorage.setItem('theme.easy.' + mode, JSON.stringify(theme));
    } catch {
      // Keep the palette in memory.
    }
  }

  constructor() {

    if (typeof window !== 'undefined') {
      try {
        const savedMode = localStorage.getItem(this.STORAGE_LIGHT_DARK_KEY) as 'light' | 'dark' | 'system' | null;
        if (savedMode && ['light', 'dark', 'system'].includes(savedMode)) {
          this.lightDarkTheme.set(savedMode);
        }
        const savedColorId = localStorage.getItem(this.STORAGE_COLOR_KEY);
        if (savedColorId) this.setColorTheme(savedColorId);
      } catch {
        // Storage may be unavailable. The theme remains usable in memory.
      }
    }

    effect(() => {
      const lightDarkTheme = this.lightDarkTheme();
      const colorScheme =
        lightDarkTheme === 'system' ? 'light dark' : lightDarkTheme;
      document.body.style.setProperty('color-scheme', colorScheme);

      document.documentElement.classList.toggle('dark', this.mode() === 'dark');

      if (typeof window !== 'undefined') {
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

  // Custom Color theme code
  private readonly themesColor: ColorTheme[] = [
    {
      id: 'blue',
      primary: '#1976D2',
      displayName: 'Blue',
    },
    { id: 'green', primary: '#00796B', displayName: 'Green' },
    { id: 'orange', primary: '#E65100', displayName: 'Orange' },
    { id: 'purple', primary: '#6200EE', displayName: 'Purple' },
    { id: 'red', primary: '#C2185B', displayName: 'Red' },
  ];

  currentColorTheme = signal<ColorTheme>(this.themesColor[0]);

  getColorThemes(): ColorTheme[] {
    return this.themesColor;
  }

  setColorTheme(themeId: string): void {
    if (themeId === 'easy') {
      this.currentColorTheme.set({ id: 'easy', primary: this.palette().primary, displayName: 'Easy Material Theming' });
      return;
    }
    const theme = this.themesColor.find((t) => t.id === themeId);
    if (theme) {
      this.currentColorTheme.set(theme);
    }
  }

  updateThemeClass = effect(() => {
    const theme = this.currentColorTheme();
    document.body.classList.remove(
      ...this.themesColor.map((t) => `${t.id}-theme`),
    );
    const easy = theme.id === 'easy';
    document.body.classList.toggle('easy-theme', easy);
    // Keep typography, elevation and shape tokens from the base theme.
    document.body.classList.add(easy ? 'blue-theme' : `${theme.id}-theme`);
    for (const key of colorKeys) {
      const property = '--easy-' + key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
      if (easy) document.body.style.setProperty(property, this.palette()[key]);
      else document.body.style.removeProperty(property);
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(this.STORAGE_COLOR_KEY, theme.id);
      } catch {
        // Storage may be unavailable. The theme remains usable in memory.
      }
    }
  });
}
