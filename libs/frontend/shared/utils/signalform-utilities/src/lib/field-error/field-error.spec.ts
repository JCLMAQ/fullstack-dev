import { signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FieldError } from './field-error';

describe('FieldError', () => {
  let component: FieldError;
  let fixture: ComponentFixture<FieldError>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FieldError],
      providers: [
        provideTranslateService(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FieldError);
    component = fixture.componentInstance;
    const field = TestBed.runInInjectionContext(() => form(signal('')));
    fixture.componentRef.setInput('fieldError', field());
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
