import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ButtonDemoComponent } from '../button-demo.component';

@Component({
  selector: 'lib-buttons-with-icons',
  imports: [MatButtonModule, MatIcon, ButtonDemoComponent],
  template: `
    <div
      class="bg-surface-container p-6 flex flex-col gap-4 rounded-lg mat-elevation-z3"
    >
      <h3 class="text-lg">Buttons with Icons</h3>
      <div class="flex gap-2 flex-wrap">
        <lib-button-demo [variantClasses]="variantClasses()">
          <button matButton="filled" [class]="variantClasses()">
            <mat-icon>star</mat-icon>
            Favorite
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="accent">
          <button matButton="filled" class="accent" [class]="variantClasses()">
            <mat-icon>add</mat-icon>
            Add Item
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()">
          <button matButton="outlined" [class]="variantClasses()">
            <mat-icon>save</mat-icon>
            Save
          </button>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()" baseClass="error">
          <button matButton="outlined" class="error" [class]="variantClasses()">
            <mat-icon>delete</mat-icon>
            Delete
          </button>
        </lib-button-demo>
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="secondary"
        >
          <button matButton="text" class="secondary" [class]="variantClasses()">
            <mat-icon>help</mat-icon>
            Help
          </button>
        </lib-button-demo>
      </div>
    </div>
  `,
})
export class ButtonsWithIconsComponent {
  variantClasses = input<string>('');
}
