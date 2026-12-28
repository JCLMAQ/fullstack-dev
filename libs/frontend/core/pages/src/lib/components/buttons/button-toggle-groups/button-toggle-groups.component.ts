import { Component, input } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { ButtonDemoComponent } from '../button-demo.component';

@Component({
  selector: 'lib-button-toggle-groups',
  imports: [MatButtonToggleModule, MatIcon, ButtonDemoComponent],
  template: `
    <div
      class="bg-surface-container p-6 flex flex-col gap-4 rounded-lg mat-elevation-z3"
    >
      <h3 class="text-lg mb-2">Button Toggle Groups</h3>

      <div class="flex gap-4 justify-center flex-wrap">
        <lib-button-demo [variantClasses]="variantClasses()">
          <mat-button-toggle-group
            [class]="variantClasses()"
            hideSingleSelectionIndicator="true"
            value="list"
          >
            <mat-button-toggle value="list">List View</mat-button-toggle>
            <mat-button-toggle value="grid">Grid View</mat-button-toggle>
            <mat-button-toggle value="card">Card View</mat-button-toggle>
          </mat-button-toggle-group>
        </lib-button-demo>
        <lib-button-demo [variantClasses]="variantClasses()">
          <mat-button-toggle-group
            multiple
            [class]="variantClasses()"
            hideMultipleSelectionIndicator="true"
            [value]="['bold']"
          >
            <mat-button-toggle value="bold">
              <mat-icon>format_bold</mat-icon>
            </mat-button-toggle>
            <mat-button-toggle value="italic">
              <mat-icon>format_italic</mat-icon>
            </mat-button-toggle>
            <mat-button-toggle value="underline">
              <mat-icon>format_underlined</mat-icon>
            </mat-button-toggle>
          </mat-button-toggle-group>
        </lib-button-demo>

        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="contrast"
        >
          <mat-button-toggle-group
            class="contrast"
            [class]="variantClasses()"
            hideSingleSelectionIndicator="true"
            value="list"
          >
            <mat-button-toggle value="list">List View</mat-button-toggle>
            <mat-button-toggle value="grid">Grid View</mat-button-toggle>
            <mat-button-toggle value="card">Card View</mat-button-toggle>
          </mat-button-toggle-group>
        </lib-button-demo>
        <lib-button-demo
          [variantClasses]="variantClasses()"
          baseClass="contrast"
        >
          <mat-button-toggle-group
            multiple
            class="contrast"
            [class]="variantClasses()"
            hideMultipleSelectionIndicator="true"
            [value]="['bold']"
          >
            <mat-button-toggle value="bold">
              <mat-icon>format_bold</mat-icon>
            </mat-button-toggle>
            <mat-button-toggle value="italic">
              <mat-icon>format_italic</mat-icon>
            </mat-button-toggle>
            <mat-button-toggle value="underline">
              <mat-icon>format_underlined</mat-icon>
            </mat-button-toggle>
          </mat-button-toggle-group>
        </lib-button-demo>
      </div>
    </div>
  `,
})
export class ButtonToggleGroupsComponent {
  variantClasses = input<string>('');
}
