import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { componentsRoutes } from './components.routes';

describe('Components menu', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideNativeDateAdapter(),
        provideRouter(
          [{ path: 'components', children: componentsRoutes }],
          withComponentInputBinding(),
        ),
      ],
    });
  });

  it.each([
    ['', 'h1'],
    ['/dialog', 'button'],
    ['/inputs', 'mat-datepicker'],
    ['/panels', 'mat-expansion-panel'],
    ['/progress', 'mat-spinner'],
    ['/stepper', 'mat-stepper'],
    ['/table', 'mat-paginator'],
    ['/tabs', 'mat-tab-group'],
  ])('renders /components%s', async (path, selector) => {
    const harness = await RouterTestingHarness.create('/components' + path);
    expect(harness.routeNativeElement?.querySelector(selector)).toBeTruthy();
  });

  it.each([
    ['', true, true],
    ['/button-types', true, false],
    ['/button-toggle', false, true],
  ] as const)(
    'shows the examples for /components/buttons%s',
    async (path, types, toggles) => {
      const harness = await RouterTestingHarness.create(
        '/components/buttons' + path,
      );
      const page = harness.routeNativeElement;
      expect(!!page?.querySelector('lib-filled-buttons')).toBe(types);
      expect(!!page?.querySelector('lib-button-toggle-groups')).toBe(toggles);
    },
  );
});
