import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ButtonDemoComponent } from '../button-demo.component';

@Component({
  selector: 'lib-elevated-buttons',
  imports: [MatButtonModule, ButtonDemoComponent],
  template: `
    <div
      class="bg-surface-container p-6 flex flex-col gap-4 rounded-lg mat-elevation-z3"
    >
      <h3 class="text-lg">Elevated</h3>
      <div class="flex gap-2 flex-wrap">
        <lib-button-demo [variantClasses]="variantClasses()">
          <button matButton="elevated" [class]="variantClasses()">
            Primary
          </button>
        </lib-button-demo>
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="secondary"
        >
          <button
            matButton="elevated"
            class="secondary"
            [class]="variantClasses()"
          >
            Secondary
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="accent">
          <button
            matButton="elevated"
            class="accent"
            [class]="variantClasses()"
          >
            Accent
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="error">
          <button matButton="elevated" class="error" [class]="variantClasses()">
            Error
          </button>
        </lib-button-demo>
      </div>
    </div>
  `,
})
export class ElevatedButtonsComponent {
  variantClasses = input<string>('');
}
