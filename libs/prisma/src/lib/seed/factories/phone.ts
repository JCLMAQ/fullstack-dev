import { faker } from '@faker-js/faker';
import {
  PhoneNumberFormat,
  PhoneNumberType,
  PhoneNumberUtil,
} from 'google-libphonenumber';

const phones = PhoneNumberUtil.getInstance();
const regions = phones.getSupportedRegions();

export function generatePhone(mobile: boolean, region?: string) {
  const countryIso = region ?? faker.helpers.arrayElement(regions);
  const example =
    phones.getExampleNumberForType(
      countryIso,
      mobile ? PhoneNumberType.MOBILE : PhoneNumberType.FIXED_LINE,
    ) ?? phones.getExampleNumber(countryIso);
  if (!example) throw new Error(`No phone example for ${countryIso}`);

  // Keep the national prefix and vary the subscriber digits.
  const template = phones.format(example, PhoneNumberFormat.NATIONAL).replace(/\D/g, '');
  for (let attempt = 0; attempt < 30; attempt++) {
    const number = template.slice(0, -3) + faker.string.numeric(3);
    const parsed = phones.parse(number, countryIso);
    if (phones.isValidNumberForRegion(parsed, countryIso)) {
      return {
        countryIso,
        countryCode: `+${parsed.getCountryCode()}`,
        // The form requires at least six characters, even for short island numbers.
        number: number.length < 6 ? phones.format(parsed, PhoneNumberFormat.E164) : number,
      };
    }
  }
  throw new Error(`Could not generate a valid phone for ${countryIso}`);
}
