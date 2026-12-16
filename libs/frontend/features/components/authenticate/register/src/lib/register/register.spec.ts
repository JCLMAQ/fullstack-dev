import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppStore } from '@fe/stores';
import { provideTranslateService } from '@ngx-translate/core';
import { IAM_AUTH_TOKEN } from '@fe/tokens';
import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: AppStore, useValue: {} },
        { provide: IAM_AUTH_TOKEN, useValue: { emailCheck: async () => false } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
