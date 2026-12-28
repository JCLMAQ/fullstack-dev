import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ButtonDemoComponent } from '../button-demo.component';

@Component({
  selector: 'lib-icon-buttons',
  imports: [MatButtonModule, MatIcon, ButtonDemoComponent],
  template: `
    <div
      class="bg-surface-container p-6 flex flex-col gap-4 rounded-lg mat-elevation-z3"
    >
      <h3 class="text-lg">Icon Buttons</h3>
      <div class="flex gap-2 flex-wrap">
        <!-- Icon Buttons -->
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="primary"
        >
          <button matIconButton class="primary" [class]="variantClasses()">
            <mat-icon>star</mat-icon>
          </button>
        </lib-button-demo>
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="secondary"
        >
          <button matIconButton class="secondary" [class]="variantClasses()">
            <mat-icon>favorite</mat-icon>
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="accent">
          <button matIconButton class="accent" [class]="variantClasses()">
            <mat-icon>share</mat-icon>
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="error">
          <button matIconButton class="error" [class]="variantClasses()">
            <mat-icon>delete</mat-icon>
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()">
          <button matIconButton [class]="variantClasses()">
            <mat-icon>settings</mat-icon>
          </button>
        </lib-button-demo>
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="secondary"
        >
          <button matIconButton class="secondary" [class]="variantClasses()">
            <mat-icon>edit</mat-icon>
          </button>
        </lib-button-demo>
      </div>
    </div>
  `,
})
export class IconButtonsComponent {
  variantClasses = input<string>('');
}
