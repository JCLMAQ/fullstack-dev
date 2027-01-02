import type { PhoneNumberInput } from './phone-number-input';
import { Country } from './types/country.model';
import { inject, signal, type WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { PhoneNumberFormat, PhoneNumberUtil } from 'google-libphonenumber';
import { CountryCode } from './data/country-code';
import { CountryISO } from './enums/country-iso.enum';
import { CountryDataService } from './services/country-data/country-data.service';
import { GeoIpService } from './services/geo-ip/geo-ip.service';
import { GeoData } from './types/geo.type';
type Options = Pick<
  PhoneNumberInput,
  | 'initialValue'
  | 'autoSelectCountry'
  | 'autoIpLookup'
  | 'autoSelectedCountry'
  | 'includeDialCode'
  | 'outputNumberFormat'
  | 'enablePlaceholder'
  | 'visibleCountries'
  | 'preferredCountries'
  | 'excludedCountries'
  | 'useMask'
  | 'forceSelectedCountryCode'
  | 'showMaskPlaceholder'
  | 'localizeCountryNames'
>;

export class PhoneCountries {
  allCountries: Country[] = [];
  filter(value: string) {
    const normalize = (text?: string) =>
      (text ?? '')
        .trim()
        .toLocaleLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const query = normalize(value);
    const countries = this.allCountries ?? [];
    return query ? countries.filter((country) => normalize(country?.name).includes(query)) : countries;
  }
  readonly isLoading = signal(true);
  private readonly phoneNumberUtil = PhoneNumberUtil.getInstance();
  private readonly destroyRef = inject(DestroyRef);
  constructor(
    private readonly options: Options,
    private readonly telFormState: WritableSignal<{ prefix: Country | null; number: string }>,
  ) {}
  private readonly countryCodeData = inject(CountryCode);
  private readonly geoIpService = inject(GeoIpService);
  private readonly countryDataService = inject(CountryDataService);
  fetchCountryData(): void {
    const processedCountries = this.countryDataService.processCountries(
      this.countryCodeData,
      this.options.enablePlaceholder(),
      this.options.includeDialCode(),
      this.options.visibleCountries(),
      this.options.preferredCountries(),
      this.options.excludedCountries(),
      this.options.useMask(),
      this.options.forceSelectedCountryCode(),
      this.options.showMaskPlaceholder(),
      this.options.outputNumberFormat(),
      this.options.localizeCountryNames(),
    );
    this.allCountries = processedCountries;
  }

  /**
   * Performs a geo IP lookup and sets the prefix based on the country retrieved.
   */
  private geoIpLookup(): void {
    this.geoIpService
      .geoIpLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data: GeoData) => {
          console.log('GeoIP detected country:', data.country_code);
          const country = this.allCountries?.find((c) => c.iso2 === data.country_code?.toLowerCase()) || null;
          if (country) {
            console.log('Country found:', country.name, country.dialCode);
            this.updatePrefix(country);
          } else {
            console.warn('Country not found in list, using fallback');
            this.setAutoSelectedCountry();
          }
        },
        error: (err) => {
          console.error('GeoIP lookup failed:', err);
          this.setAutoSelectedCountry();
          this.isLoading.set(false);
        },
        complete: () => {
          this.isLoading.set(false);
        },
      });
  }
  private updatePrefix(prefix: Country | null): void {
    this.telFormState.update((state) => ({ ...state, prefix }));
  }

  /**
   * Updates the number in the state.
   */
  private updateNumber(number: string): void {
    this.telFormState.update((state) => ({ ...state, number }));
  }
  setInitialTelValue(): void {
    if (!this.options.initialValue()) {
      if (this.options.autoSelectCountry()) {
        if (this.options.autoIpLookup()) {
          this.geoIpLookup();
        } else {
          this.setAutoSelectedCountry();
          this.isLoading.set(false);
        }
      } else {
        this.isLoading.set(false);
      }
    } else {
      try {
        const parsedNumber = this.phoneNumberUtil.parse(
          this.options.initialValue(),
          this.options.autoSelectedCountry().toUpperCase() || undefined,
        );
        const countryCode = parsedNumber.getCountryCode();
        const preferred = this.allCountries.find(
          (c) => c.iso2 === this.options.autoSelectedCountry().toLowerCase() && c.dialCode === String(countryCode),
        );
        const country =
          preferred ??
          this.allCountries?.find((c) => {
            if (c.dialCode === countryCode?.toString()) {
              if (c.areaCodes) {
                return c.areaCodes?.find((ac) => parsedNumber.getNationalNumber()?.toString().startsWith(ac));
              } else if (c.priority === 0) {
                return c;
              }
            }
            return undefined;
          });

        if (country) {
          this.updatePrefix(country);
        }

        const formattedOnlyNumber = this.phoneNumberUtil.format(
          parsedNumber,
          this.options.includeDialCode() || country?.iso2 === 'mp'
            ? this.options.outputNumberFormat()
            : PhoneNumberFormat.NATIONAL,
        );

        if (formattedOnlyNumber) {
          this.updateNumber(formattedOnlyNumber);
        }
      } catch {
        this.updateNumber(this.options.initialValue());
      } finally {
        this.isLoading.set(false);
      }
    }
  }

  /**
   * Set the auto selected country based on the specified criteria.
   */
  private setAutoSelectedCountry(): void {
    const autoSelectedCountry = this.allCountries?.find(
      (country) => country?.iso2 === this.options.autoSelectedCountry(),
    );

    if (autoSelectedCountry) {
      console.log('Using autoSelectedCountry input:', autoSelectedCountry.name);
      this.updatePrefix(autoSelectedCountry);
    } else {
      const defaultCountry = this.allCountries?.find((country) => country?.iso2 === CountryISO.Belgium);
      if (defaultCountry) {
        console.log('Using Belgium as default:', defaultCountry.name, defaultCountry.dialCode);
        this.updatePrefix(defaultCountry);
      } else {
        const firstCountry = this.allCountries?.[0];
        console.log('Belgium not found, using first country:', firstCountry?.name, firstCountry?.dialCode);
        this.updatePrefix(firstCountry || null);
      }
    }
  }
}
