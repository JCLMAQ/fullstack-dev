import { Component, computed, input, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { FormsModule } from '@angular/forms';
import { FilledButtonsComponent } from './filled-buttons/filled-buttons.component';
import { ElevatedButtonsComponent } from './elevated-buttons/elevated-buttons.component';
import { OutlinedButtonsComponent } from './outlined-buttons/outlined-buttons.component';
import { TextButtonsComponent } from './text-buttons/text-buttons.component';
import { IconButtonsComponent } from './icon-buttons/icon-buttons.component';
import { ButtonsWithIconsComponent } from './buttons-with-icons/buttons-with-icons.component';
import { ButtonToggleGroupsComponent } from './button-toggle-groups/button-toggle-groups.component';

@Component({
  selector: 'lib-buttons',
  imports: [
    MatButtonToggleModule,
    FormsModule,
    FilledButtonsComponent,
    ElevatedButtonsComponent,
    OutlinedButtonsComponent,
    TextButtonsComponent,
    IconButtonsComponent,
    ButtonsWithIconsComponent,
    ButtonToggleGroupsComponent,
  ],
  template: `
    <h2 class="text-2xl mb-6">Buttons</h2>
    <p class="text-outline mb-4">
      Use normal matButton, then add the classes given below each variant to use
      that kind of button.
    </p>

    <div class="flex items-center flex-wrap mb-8 gap-8">
      <div class="flex flex-wrap gap-2 items-center">
        <h3 class="text-md">Shape</h3>
        <mat-button-toggle-group
          [(ngModel)]="shape"
          class="square small"
          hideSingleSelectionIndicator="true"
        >
          <mat-button-toggle value="square">Square</mat-button-toggle>
          <mat-button-toggle value="">Rounded</mat-button-toggle>
        </mat-button-toggle-group>
      </div>

      <div class="flex flex-wrap gap-2 items-center">
        <h3 class="text-md">Size</h3>
        <mat-button-toggle-group
          [(ngModel)]="size"
          class="square small"
          hideSingleSelectionIndicator="true"
        >
          <mat-button-toggle value="small">Small</mat-button-toggle>
          <mat-button-toggle value="medium">Medium</mat-button-toggle>
          <mat-button-toggle value="">Large</mat-button-toggle>
        </mat-button-toggle-group>
      </div>
    </div>

    <div class="grid lg:grid-cols-2 grid-cols-1 gap-6">
      @if (section() !== 'toggle') {
        <lib-filled-buttons
          [variantClasses]="variantsClasses()"
        ></lib-filled-buttons>
        <lib-elevated-buttons
          [variantClasses]="variantsClasses()"
        ></lib-elevated-buttons>
        <lib-outlined-buttons
          [variantClasses]="variantsClasses()"
        ></lib-outlined-buttons>
        <lib-text-buttons
          [variantClasses]="variantsClasses()"
        ></lib-text-buttons>
        <lib-icon-buttons
          [variantClasses]="variantsClasses()"
        ></lib-icon-buttons>
        <lib-buttons-with-icons
          [variantClasses]="variantsClasses()"
        ></lib-buttons-with-icons>
      }
      @if (section() !== 'types') {
        <lib-button-toggle-groups
          [variantClasses]="variantsClasses()"
        ></lib-button-toggle-groups>
      }
    </div>
  `,
})
export default class ButtonsComponent {
  readonly section = input<'types' | 'toggle'>();

  shape = signal<string>('');
  size = signal<string>('');

  variantsClasses = computed(() => {
    return this.shape() + ' ' + this.size();
  });
}
