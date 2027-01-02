import type { Address, UserWithBasicRelations } from '@db/prisma';
import type { Language } from '@fe/services';
import type { UserFormData } from './user-detail.schema';

function createAddressModel(): Address {
  return {
    id: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    userId: '',
    street: '',
    buildingNum: '',
    aptNum: '',
    city: '',
    state: '',
    zipCode: '',
    country: '',
    countryIso: '',
    addressType: null,
    isPrimary: false,
  };
}

export function emptyUser(): UserFormData {
  return {
    id: '',
    email: '',
    firstName: '',
    lastName: '',
    title: null,
    nickName: '',
    Gender: null,
    Language: null,
    photoUrl: '',
    dateOfBirth: null,
    emergencyContact: {
      hasEmergencyContact: false,
      emergencyContactName: '',
      emergencyContactPhone: '',
    },
    position: null,
    jobTitle: '',
    isValidated: null,
    isSuspended: null,
    managerId: '',
    published: null,
    isPublic: null,
    addresses: [createAddressModel()],
  };
}
export function userFormData(
  selectedItem: UserWithBasicRelations,
  languages: readonly Language[],
): UserFormData {
  return {
    id: selectedItem.id,
    email: selectedItem.email,
    firstName: selectedItem.firstName ?? '',
    lastName: selectedItem.lastName ?? '',
    title: selectedItem.title,
    nickName: selectedItem.nickName ?? '',
    Gender: selectedItem.Gender,
    Language: languages.find((l) => l.id === selectedItem.languageId) ?? null,
    photoUrl: selectedItem.photoUrl ?? '',
    dateOfBirth: selectedItem.dateOfBirth,
    emergencyContact: {
      hasEmergencyContact: selectedItem.hasEmergencyContact ?? false,
      emergencyContactName: selectedItem.emergencyContactName ?? '',
      emergencyContactPhone: selectedItem.emergencyContactPhone ?? '',
    },
    position: selectedItem.position,
    jobTitle: selectedItem.jobTitle ?? '',
    addresses: selectedItem.Address ?? [],
    isValidated: selectedItem.isValidated,
    isSuspended: selectedItem.isSuspended,
    managerId: selectedItem.managerId ?? '',
    published: selectedItem.published,
    isPublic: selectedItem.isPublic,
  };
}
