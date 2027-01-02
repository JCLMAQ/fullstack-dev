import { computed, inject, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import type { TextLabels } from './types/text-labels.type';

export function phoneLabels(enableI18n: Signal<boolean>, textLabels: Signal<TextLabels>) {
  const translate = inject(TranslateService);
  const translationUpdate = toSignal(translate.onLangChange);
  return computed(() => {
    // Forcer la réévaluation quand la langue change
    translationUpdate();

    if (!enableI18n()) {
      return textLabels();
    }

    const getTranslation = (key: string, fallback?: string) => {
      const translation = translate.instant(key);
      return translation !== key ? translation : fallback || '';
    };

    return {
      mainLabel: getTranslation('PHONE_INPUT.MAIN_LABEL', textLabels().mainLabel),
      codePlaceholder: getTranslation('PHONE_INPUT.CODE_PLACEHOLDER', textLabels().codePlaceholder),
      searchPlaceholderLabel: getTranslation('PHONE_INPUT.SEARCH_PLACEHOLDER', textLabels().searchPlaceholderLabel),
      noEntriesFoundLabel: getTranslation('PHONE_INPUT.NO_ENTRIES_FOUND', textLabels().noEntriesFoundLabel),
      nationalNumberLabel: getTranslation('PHONE_INPUT.NATIONAL_NUMBER_LABEL', textLabels().nationalNumberLabel),
      hintLabel: getTranslation('PHONE_INPUT.HINT_LABEL', textLabels().hintLabel),
      invalidNumberError: getTranslation('PHONE_INPUT.INVALID_NUMBER_ERROR', textLabels().invalidNumberError),
      requiredError: getTranslation('PHONE_INPUT.REQUIRED_ERROR', textLabels().requiredError),
      numberTooLongError: getTranslation('PHONE_INPUT.NUMBER_TOO_LONG_ERROR', textLabels().numberTooLongError),
    };
  });
}

export const defaultLabels: TextLabels = {
  mainLabel: 'Phone number',
  codePlaceholder: 'Code',
  searchPlaceholderLabel: 'Search',
  noEntriesFoundLabel: 'No countries found',
  nationalNumberLabel: 'Number',
  hintLabel: 'Select country and type your phone number',
  invalidNumberError: 'Number is not valid',
  requiredError: 'This field is required',
  numberTooLongError: 'Phone number is too long',
};
