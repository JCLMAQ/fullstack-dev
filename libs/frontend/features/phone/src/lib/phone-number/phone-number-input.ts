import { NgClass, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldAppearance } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MAT_SELECT_CONFIG, MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { IMaskModule } from 'angular-imask';
import { PhoneNumberFormat } from 'google-libphonenumber';
import { PhoneLength } from './phone-length';
import { PhoneCountries } from './phone-countries';
import { PhoneFormatting } from './phone-formatting';
import { phoneLabels, defaultLabels } from './phone-labels';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { CountryCode } from './data/country-code';
import { CountryISO } from './enums/country-iso.enum';
import { PhoneIcon } from './phone-icon/phone-icon';
import { CountryDataService } from './services/country-data/country-data.service';
import { GeoIpService } from './services/geo-ip/geo-ip.service';
import { Country } from './types/country.model';
import { TextLabels } from './types/text-labels.type';

interface TelFormState {
  prefix: Country | null;
  number: string;
}

@Component({
  selector: 'lib-phone-number',
  templateUrl: './phone-number-input.html',
  styleUrl: './phone-number-input.scss',
  imports: [
    FormsModule,
    MatSelectModule,
    MatAutocompleteModule,
    NgTemplateOutlet,
    NgClass,
    MatInputModule,
    MatTooltipModule,
    PhoneIcon,
    IMaskModule,
  ],
  providers: [
    CountryCode,
    {
      provide: MAT_SELECT_CONFIG,
      useValue: { overlayPanelClass: 'tel-mat-select-pane' },
    },
    GeoIpService,
    CountryDataService,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhoneNumberInput implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  numberInput = viewChild<ElementRef>('numberInput');

  private readonly telFormState = signal<TelFormState>({
    prefix: null,
    number: '',
  });

  protected readonly searchFilter = signal<string>('');

  protected readonly selectedPrefix = computed(() => this.telFormState().prefix);
  protected readonly phoneNumber = computed(() => this.telFormState().number);

  protected readonly filteredCountries = computed(() => this.countries.filter(this.searchFilter()));

  required = model<boolean>(false);
  disabled = model<boolean>(false);
  readonly readOnly = input(false);
  appearance = input<MatFormFieldAppearance>('outline');
  enablePlaceholder = input<boolean>(true);
  autoIpLookup = input<boolean>(true);
  autoSelectCountry = input<boolean>(true);
  autoSelectedCountry = input<CountryISO | string>('');
  numberValidation = input<boolean>(true);
  iconMakeCall = input<boolean>(true);
  initialValue = model<string>('');
  enableSearch = input<boolean>(true);
  includeDialCode = input<boolean>(false);
  emojiFlags = input<boolean>(false);
  hidePhoneIcon = input<boolean>(false);
  localizeCountryNames = input<boolean>(false);
  preferredCountries = input<(CountryISO | string)[]>([]);
  visibleCountries = input<(CountryISO | string)[]>([]);
  excludedCountries = input<(CountryISO | string)[]>([]);
  enableI18n = input<boolean>(false);
  textLabels = input<TextLabels>(defaultLabels);
  mainLabel = input<string>('');
  useMask = input<boolean>(false);
  forceSelectedCountryCode = input<boolean>(false);
  showMaskPlaceholder = input<boolean>(false);
  outputNumberFormat = input<PhoneNumberFormat.E164 | PhoneNumberFormat.INTERNATIONAL | PhoneNumberFormat.RFC3966>(
    PhoneNumberFormat.INTERNATIONAL,
  );
  enableInputMaxLength = input<boolean>(true);

  currentValue = output<string>();
  currentCountryCode = output<string>();
  currentCountryISO = output<string>();

  isFocused = signal<boolean>(false);

  readonly countries = new PhoneCountries(this, this.telFormState);
  readonly isLoading = this.countries.isLoading;
  get allCountries() {
    return this.countries.allCountries;
  }
  set allCountries(value: Country[]) {
    this.countries.allCountries = value;
  }
  readonly formatting = new PhoneFormatting(this, this.telFormState);
  readonly formattedPhoneNumber = this.formatting.formattedPhoneNumber;
  readonly validationError = this.formatting.validationError;
  readonly lengthPolicy = new PhoneLength(this, this.selectedPrefix, this.phoneNumber);
  readonly getMaxInputLength = this.lengthPolicy.getMaxInputLength;
  readonly translatedLabels = phoneLabels(this.enableI18n, this.textLabels);
  constructor() {
    effect(() => this.currentValue.emit(this.formattedPhoneNumber()));

    effect(() => {
      const prefix = this.selectedPrefix();
      this.currentCountryCode.emit(prefix?.dialCode ? `+${prefix.dialCode}` : '');
      this.currentCountryISO.emit(prefix?.iso2 || '');
    });

    effect(() => {
      const prefix = this.selectedPrefix();
      if (prefix && !this.isLoading() && !this.readOnly()) {
        setTimeout(() => {
          this.numberInput()?.nativeElement?.focus();
        });
      }
    });

    effect(() => {
      const prefix = this.selectedPrefix();
      if (this.includeDialCode() && prefix?.dialCode) {
        const currentNumber = this.phoneNumber();
        if (!currentNumber.startsWith('+' + prefix.dialCode)) {
          this.updateNumber('+' + prefix.dialCode);
        }
      }
    });
  }

  ngOnInit() {
    this.countries.fetchCountryData();
    const timer = setTimeout(() => this.countries.setInitialTelValue());
    this.destroyRef.onDestroy(() => clearTimeout(timer));
  }
  protected readonly sameCountry = (a: Country | null, b: Country | null) => a?.iso2 === b?.iso2;

  protected readonly displayPrefix = (country: Country | null): string => {
    if (!country) return '';
    return this.includeDialCode() || country.iso2 === 'mp' ? country.iso2.toUpperCase() : `+${country.dialCode}`;
  };

  protected resetCountrySearch(input: HTMLInputElement): void {
    this.searchFilter.set('');
    input.value = this.displayPrefix(this.selectedPrefix());
  }
  onInputFocus() {
    this.isFocused.set(true);
  }
  onInputBlur() {
    this.isFocused.set(false);
  }
  onNumberChange(value: string) {
    this.formatting.onNumberChange(value);
  }
  onPrefixChange(prefix: Country) {
    this.telFormState.update((state) => ({ ...state, prefix }));
  }
  onSearchChange(value: string) {
    this.searchFilter.set(value);
  }
  private updateNumber(number: string) {
    this.telFormState.update((state) => ({ ...state, number }));
  }
}
