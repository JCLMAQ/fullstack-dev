import type { PhoneNumberInput } from './phone-number-input';
import { Country } from './types/country.model';
import { computed, type WritableSignal } from '@angular/core';
import { PhoneNumber, PhoneNumberFormat, PhoneNumberUtil } from 'google-libphonenumber';
type Options = Pick<PhoneNumberInput, 'includeDialCode' | 'outputNumberFormat' | 'numberValidation' | 'numberInput'>;

export class PhoneFormatting {
  private readonly phoneNumberUtil = PhoneNumberUtil.getInstance();
  constructor(
    private readonly options: Options,
    private readonly telFormState: WritableSignal<{ prefix: Country | null; number: string }>,
  ) {}
  private readonly selectedPrefix = computed(() => this.telFormState().prefix);
  // Signal pour le numéro formaté final
  readonly formattedPhoneNumber = computed(() => {
    const state = this.telFormState();
    const number = state.number;
    const prefix = state.prefix;

    if (!number) {
      return '';
    }

    const value =
      prefix?.dialCode && !this.options.includeDialCode() && prefix.iso2 !== 'mp'
        ? '+' + prefix.dialCode + number
        : number;

    try {
      const parsed = this.phoneNumberUtil.parse(value, prefix?.iso2);
      return this.phoneNumberUtil.format(parsed, this.options.outputNumberFormat());
    } catch {
      return value;
    }
  });

  // Signal pour la validation
  readonly validationError = computed(() => {
    if (!this.options.numberValidation()) {
      return null;
    }

    const phone = this.formattedPhoneNumber();
    const prefix = this.selectedPrefix();

    if (!phone || !prefix) {
      return null;
    }

    try {
      const parsed = this.phoneNumberUtil.parse(phone, prefix.iso2);
      if (!this.phoneNumberUtil.isValidNumber(parsed)) {
        return { invalidPhoneNumber: true };
      }
      return null;
    } catch {
      return { invalidPhoneNumber: true };
    }
  });
  onNumberChange(value: string): void {
    const inputElement = this.options.numberInput()?.nativeElement;
    const cursorPosition = inputElement?.selectionStart;

    this.telFormState.update((state) => ({ ...state, number: value }));

    // Restore cursor position after formatting
    if (inputElement && cursorPosition !== null) {
      const prefix = this.selectedPrefix();
      if (prefix) {
        try {
          const fullNumber = this.options.includeDialCode() ? value : `+${prefix.dialCode}${value}`;
          const parsed = this.phoneNumberUtil.parse(fullNumber, prefix.iso2);

          this.setCursorPosition(inputElement, cursorPosition, parsed, value);
        } catch {
          // Invalid number, don't adjust cursor
        }
      }
    }
  }
  private setCursorPosition(
    inputElement: HTMLInputElement,
    cursorPosition: number,
    parsed: PhoneNumber,
    currentValue: string,
  ): void {
    if (!this.options.numberValidation()) {
      return;
    }

    const nationalNumber = this.phoneNumberUtil.format(
      parsed,
      this.options.includeDialCode() ? this.options.outputNumberFormat() : PhoneNumberFormat.NATIONAL,
    );

    const newCursorPosition = this.adjustCursorPosition(cursorPosition, currentValue, nationalNumber);

    setTimeout(() => {
      inputElement.setSelectionRange(newCursorPosition, newCursorPosition);
    }, 0);
  }

  /**
   * Adjusts the cursor position accounting for formatting changes.
   */
  private adjustCursorPosition(originalPosition: number, oldValue: string, newValue: string): number {
    let cursorPosition = originalPosition;
    const spaceCountBefore = this.countSpacesBeforePosition(oldValue, originalPosition);
    const spaceCountAfter = this.countSpacesBeforePosition(newValue, cursorPosition);

    cursorPosition += spaceCountAfter - spaceCountBefore;

    if (originalPosition === oldValue.length) {
      return newValue.length;
    }

    cursorPosition = Math.max(0, Math.min(cursorPosition, newValue.length));
    return cursorPosition;
  }

  /**
   * Counts spaces before a position in a string.
   */
  private countSpacesBeforePosition(value: string, position: number): number {
    return value
      .slice(0, position)
      .split('')
      .filter((char) => char === ' ').length;
  }
}
