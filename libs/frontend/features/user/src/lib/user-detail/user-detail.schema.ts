import { apply, applyEach, disabled, schema } from '@angular/forms/signals';
import type { Address, Gender, Position, Title } from '@db/prisma';
import type { Language } from '@fe/services';
import { buildAddressSection } from '@fe/address';
import {
  baseTextSchemaMax50,
  emailSchema,
  emergencyContactSchema,
  personNameSchema,
} from '@fe/signalform-utilities';

export type UserFormData = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  title: Title | null;
  nickName: string;
  Gender: Gender | null;
  Language: Language | null;
  photoUrl: string;
  dateOfBirth: Date | null;
  emergencyContact: {
    hasEmergencyContact: boolean;
    emergencyContactName: string;
    emergencyContactPhone: string;
  };
  position: Position | null;
  jobTitle: string;
  isValidated: Date | null;
  isSuspended: Date | null;
  managerId: string;
  published: boolean | null;
  isPublic: boolean | null;
  // address: Address;
  addresses: Address[];
};

export function userDetailSchema(mode: () => 'view' | 'edit' | 'add') {
  return schema<UserFormData>((path) => {
    apply(path.email, emailSchema);
    apply(path.firstName, personNameSchema);
    apply(path.lastName, personNameSchema);
    apply(path.nickName, baseTextSchemaMax50);

    applyEach(path.addresses, (address) => {
      buildAddressSection(address);
    });

    apply(path.emergencyContact, emergencyContactSchema);

    disabled(
      path.dateOfBirth,
      ({ valueOf }) => valueOf(path.position) !== 'Individual',
    );

    disabled(
      path.jobTitle,
      ({ valueOf }) => valueOf(path.position) !== 'Manager',
    );

    const disableInView = () => mode() === 'view';

    disabled(path.email, disableInView);
    disabled(path.firstName, disableInView);
    disabled(path.lastName, disableInView);
    disabled(path.title, disableInView);
    disabled(path.nickName, disableInView);
    disabled(path.Gender, disableInView);
    disabled(path.Language, disableInView);
    disabled(path.photoUrl, disableInView);
    disabled(path.dateOfBirth, disableInView);
    disabled(path.emergencyContact.hasEmergencyContact, disableInView);
    disabled(path.position, disableInView);
    disabled(path.managerId, disableInView);
    disabled(path.published, disableInView);
    disabled(path.isPublic, disableInView);
    disabled(path.isValidated, disableInView);
    disabled(path.isSuspended, disableInView);
    disabled(path.addresses, disableInView);
  });
}
