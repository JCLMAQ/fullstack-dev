import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme-service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  afterEach(() => localStorage.clear());

  it('keeps independent palettes and removes overrides for standard themes', () => {
    service.setLightDarkTheme('light');
    service.setColor('primary', '#112233');
    service.setLightDarkTheme('dark');
    service.setColor('primary', '#abcdef');
    TestBed.tick();
    expect(document.body.style.getPropertyValue('--easy-primary')).toBe('#abcdef');
    service.setLightDarkTheme('light');
    service.setColor('primary', '#invalid');
    TestBed.tick();
    expect(document.body.style.getPropertyValue('--easy-primary')).toBe('#112233');
    expect(localStorage.getItem('theme.color')).toBe('easy');
    service.setColorTheme('green');
    TestBed.tick();
    expect(document.body.classList.contains('easy-theme')).toBe(false);
    expect(document.body.style.getPropertyValue('--easy-primary')).toBe('');
    expect(document.body.classList.contains('green-theme')).toBe(true);
  });

  it('uses the five base themes without overriding the selected mode', () => {
    expect(service.definedThemes.map(theme => theme.displayName)).toEqual(['Blue', 'Green', 'Orange', 'Purple', 'Red']);
    for (const mode of ['light', 'dark', 'system'] as const) {
      service.setLightDarkTheme(mode);
      for (const theme of service.definedThemes) {
        service.applyTheme(theme);
        TestBed.tick();
        expect(service.selectedLightDarkTheme()?.name).toBe(mode);
        expect(document.body.classList.contains(theme.id + '-theme')).toBe(true);
        expect(document.body.classList.contains('easy-theme')).toBe(false);
      }
    }
  });

  it('restores a saved dark palette after reload', () => {
    service.setLightDarkTheme('dark');
    service.applyTheme(service.definedThemes[4]);
    service.setColor('background', '#101820');
    TestBed.tick();
    TestBed.resetTestingModule();
    const restored = TestBed.inject(ThemeService);
    expect(restored.currentColorTheme().id).toBe('easy');
    expect(restored.palette().primary).toBe('#ffb4a8');
    expect(restored.palette().background).toBe('#101820');
  });
});
