import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { ValidationErrors } from './validation-errors';

describe('ValidationErrors', () => {
  let component: ValidationErrors;
  let fixture: ComponentFixture<ValidationErrors>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ValidationErrors],
    }).compileComponents();

    fixture = TestBed.createComponent(ValidationErrors);
    const field = TestBed.runInInjectionContext(() => form(signal('')));
    fixture.componentRef.setInput('fieldState', field());
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
