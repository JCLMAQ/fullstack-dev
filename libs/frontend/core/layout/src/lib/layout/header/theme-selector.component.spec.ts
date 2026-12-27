import { TestBed } from '@angular/core/testing';
import { ThemeSelectorComponent } from './theme-selector.component';

import { provideTranslateService } from '@ngx-translate/core';

describe('Theme color palettes', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({providers: [provideTranslateService()]});
  });
  afterEach(() => localStorage.clear());

  it('updates each field from its own palette and preserves ripple opacity', () => {
    const fixture = TestBed.createComponent(ThemeSelectorComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const triggers = root.querySelectorAll<HTMLButtonElement>('.trigger');
    expect(triggers).toHaveLength(6);
    triggers.forEach((trigger, index) => {
      trigger.click();
      fixture.detectChanges();
      expect(root.querySelectorAll('.palette')).toHaveLength(1);
      const samples = root.querySelectorAll<HTMLButtonElement>('.swatches button');
      expect(samples).toHaveLength(24);
      samples[index].click();
      fixture.detectChanges();
      const text = root.querySelectorAll<HTMLInputElement>('input[matInput]')[index];
      expect(text.value).toBe(samples[index].title + (index === 2 ? '1e' : ''));
      expect(samples[index].getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('synchronizes manual entry and the native picker in both directions', () => {
    const fixture = TestBed.createComponent(ThemeSelectorComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const trigger = root.querySelector<HTMLButtonElement>('.trigger');
    if (!trigger) throw new Error("Missing palette trigger");
    trigger.click();
    fixture.detectChanges();
    const text = root.querySelector<HTMLInputElement>('input[matInput]');
    const picker = root.querySelector<HTMLInputElement>('input[type=color]');
    if (!text || !picker) throw new Error('Missing color inputs');
    text.value = '#abc8';
    text.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(picker.value).toBe('#aabbcc');
    picker.value = '#123456';
    picker.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(text.value).toBe('#12345688');
    picker.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root.querySelector('.palette')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
