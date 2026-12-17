import { signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AddressForm } from './address-form';

describe('AddressForm', () => {
  let component: AddressForm;
  let fixture: ComponentFixture<AddressForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddressForm],
      providers: [provideTranslateService()],
    }).compileComponents();

    fixture = TestBed.createComponent(AddressForm);
    const address = signal({
      street: 'Rue de la Loi',
      buildingNum: '16',
      aptNum: '',
      city: 'Bruxelles',
      state: '',
      zipCode: '10000',
      country: 'Belgique',
      countryIso: 'BE',
    });
    fixture.componentRef.setInput('form', TestBed.runInInjectionContext(() => form(address)));
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('binds the editable address fields', () => {
    expect(component.form().street().value()).toBe('Rue de la Loi');
  });
});
