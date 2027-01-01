---
name: angular-material
description: Build, review and test Angular Material and CDK interfaces in this Nx workspace. Use for @angular/material or @angular/cdk imports, Material 3 themes, mat-* controls, overlays, focus, keyboard accessibility and component harnesses.
---

# Angular Material in this workspace

Inspect the owning Nx project and the nearest standalone component first. Check installed Material and CDK exports before adopting a new API. For general Angular patterns, use the angular-developer skill.

## Components and accessibility

- Import only the directives, components or modules used by the template from their public entry points. Check existing shared UI components before adding another wrapper.
- Use native buttons for actions and anchors for navigation. Give icon-only buttons a localized accessible name. Label inputs with mat-label or an associated native label and connect validation messages to the field.
- Prefer Material dialogs and menus for standard interactions. For custom interactions use CDK Overlay, FocusMonitor or FocusTrap as appropriate. Verify keyboard navigation, visible focus, Escape dismissal where supported and focus restoration to the trigger.
- Check browser-only DOM access against the project's rendering mode. Keep overlay creation out of server rendering.

## Material 3 themes

Trace the active application's global stylesheet before editing. In app-jcm, start at
`apps/frontend/app-jcm/src/styles.scss` and follow `themes/themes.scss` to the palette files.
Preserve the editable roles in `themes/_easy-theming.scss` on `body.easy-theme` so overlays inherit them.

Use paired system roles in component SCSS. For example:

```scss
:host {
  background-color: var(--mat-sys-primary-container);
  color: var(--mat-sys-on-primary-container);
}
```

Use public Sass overrides for component tokens. Avoid internal MDC selectors, deep selectors and duplicated global theme output. Check contrast and overlay colors after switching palettes, including the editable theme.

## Verification

Run the owning project's configured build and relevant tests via pnpm nx. Use TestbedHarnessEnvironment.loader(fixture) with component harnesses such as MatButtonHarness from @angular/material/button/testing. For dialogs attached to the document, use TestbedHarnessEnvironment.documentRootLoader(fixture). Assert user-visible state and keyboard behavior. Report any browser checks that could not be run.
