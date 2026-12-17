import { Component, input } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ValidationErrors } from '@fe/signalform-utilities';
import { TranslatePipe } from '@ngx-translate/core';
import type { AddressFields } from './address-form.model';

@Component({
  selector: 'lib-address-form',
  imports: [
    ValidationErrors,
    FormField,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe],
  templateUrl: './address-form.html',
  styleUrl: './address-form.scss',
})
export class AddressForm {
  readonly form = input.required<Pick<FieldTree<AddressFields>, keyof AddressFields>>();
}
