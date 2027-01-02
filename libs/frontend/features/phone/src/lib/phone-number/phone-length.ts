import type { PhoneNumberInput } from './phone-number-input';
import { Country } from './types/country.model';
import { PhoneNumberUtil, PhoneNumberFormat, PhoneNumberType } from 'google-libphonenumber';
import { getMaxPhoneNumberLength } from './utils/phone-number.utils';
type Options = Pick<PhoneNumberInput, 'includeDialCode' | 'outputNumberFormat'>;

export class PhoneLength {
  private readonly phoneNumberUtil = PhoneNumberUtil.getInstance();
  constructor(
    private readonly options: Options,
    private readonly selectedPrefix: () => Country | null,
    private readonly phoneNumber: () => string,
  ) {}
  getMaxInputLength = (countryCode?: string): number => {
    if (!countryCode) {
      return 25;
    }

    try {
      const baseMaxLength = getMaxPhoneNumberLength(countryCode);
      const currentValue = this.phoneNumber();

      const isCurrentNumberValid = this.isCurrentNumberValidAndFormatted(currentValue, countryCode);

      if (isCurrentNumberValid) {
        const formattingBuffer = this.calculateFormattingBuffer(countryCode);
        const safetyMargin = this.calculateSafetyMargin();
        return baseMaxLength + formattingBuffer + safetyMargin;
      } else {
        let minimalBuffer = this.options.includeDialCode() ? 4 : 2;

        if (this.options.includeDialCode() && this.options.outputNumberFormat() === PhoneNumberFormat.RFC3966) {
          minimalBuffer = 8;
        }

        return baseMaxLength + minimalBuffer;
      }
    } catch {
      const baseMaxLength = getMaxPhoneNumberLength(countryCode);
      return baseMaxLength + 3;
    }
  };

  private isCurrentNumberValidAndFormatted = (currentValue: string, countryCode: string): boolean => {
    if (!currentValue || currentValue.length < 3) {
      return false;
    }

    try {
      const prefix = this.selectedPrefix();
      const fullNumber = this.options.includeDialCode() ? currentValue : `+${prefix?.dialCode}${currentValue}`;

      const parsedNumber = this.phoneNumberUtil.parse(fullNumber, countryCode);
      const isValid = this.phoneNumberUtil.isValidNumber(parsedNumber);
      const hasFormatting = /[\s\-()]/.test(currentValue);

      return isValid && hasFormatting;
    } catch {
      return false;
    }
  };

  private calculateSafetyMargin = (): number => {
    let safetyMargin = 1;

    if (this.options.includeDialCode()) {
      safetyMargin += 1;
    }

    switch (this.options.outputNumberFormat()) {
      case PhoneNumberFormat.RFC3966:
        safetyMargin += 2;
        break;
      case PhoneNumberFormat.E164:
        safetyMargin += 0;
        break;
      case PhoneNumberFormat.INTERNATIONAL:
      default:
        safetyMargin += 1;
        break;
    }

    return safetyMargin;
  };

  private calculateFormattingBuffer = (countryCode: string): number => {
    try {
      const phoneUtil = PhoneNumberUtil.getInstance();
      const numberTypes = [PhoneNumberType.MOBILE, PhoneNumberType.FIXED_LINE, PhoneNumberType.FIXED_LINE_OR_MOBILE];

      let maxFormattingOverhead = 0;

      for (const numberType of numberTypes) {
        try {
          const exampleNumber = phoneUtil.getExampleNumberForType(countryCode.toUpperCase(), numberType);

          if (exampleNumber) {
            const formattedNational = phoneUtil.format(exampleNumber, PhoneNumberFormat.NATIONAL);

            const nationalNumber = exampleNumber.getNationalNumber()?.toString() || '';
            const formattingOverhead = formattedNational.length - nationalNumber.length;

            maxFormattingOverhead = Math.max(maxFormattingOverhead, formattingOverhead);
          }
        } catch {
          // Continue with next type
        }
      }

      return maxFormattingOverhead > 0 ? maxFormattingOverhead : 4;
    } catch {
      return 4;
    }
  };
}
