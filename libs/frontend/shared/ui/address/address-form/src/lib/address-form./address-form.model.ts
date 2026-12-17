import { pattern, required, schema, type SchemaPathTree } from '@angular/forms/signals';

export interface AddressFields {
  street: string;
  buildingNum: string;
  aptNum: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  countryIso: string;
}

export function buildAddressSection(
  address: Pick<SchemaPathTree<AddressFields>, 'street' | 'buildingNum' | 'city' | 'country' | 'zipCode'>,
): void {
  required(address.street, { message: 'address.streetRequired' });
  required(address.buildingNum, { message: 'address.buildingNumberRequired' });
  required(address.city, { message: 'address.cityRequired' });
  required(address.country, { message: 'address.countryRequired' });
  required(address.zipCode, { message: 'address.zipCodeRequired' });
  pattern(address.zipCode, /^\d{5}$/, { message: 'address.zipCodeMustBe5Digits' });
}

export const addressSchema = schema<AddressFields>(buildAddressSection);
