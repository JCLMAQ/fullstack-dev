import { ActivatedRoute } from '@angular/router';
import { UserPhones } from '@fe/phone';
import { MatTabsModule } from '@angular/material/tabs';
import { UserStorageService } from '@fe/auth';
import { JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { personalSchema } from './user-profile.schema';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FieldError } from '@fe/signalform-utilities';
import { TranslatePipe } from '@ngx-translate/core';
import { PersonalInfo } from '../models/personal-info';

@Component({
  selector: 'lib-user-profile',
  imports: [
    JsonPipe,
    FieldError,
    FormField,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatTabsModule,
    UserPhones,
    TranslatePipe
  ],
  templateUrl: './user-profile.html',
  styleUrl: './user-profile.scss',
})
export class UserProfile {
  protected readonly initialTab = inject(ActivatedRoute).snapshot.queryParamMap.get('tab') === 'phones' ? 1 : 0;
  protected readonly currentUser = inject(UserStorageService).user;
  personalInfo = signal<PersonalInfo>({
    firstName: '',
    lastName: '',
    dateOfBirth: new Date(),
    password: '',
    confirmPassword: '',
    hasEmergencyContact: false,
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  personalForm = form(this.personalInfo, personalSchema);
}
