import { MatSnackBar } from '@angular/material/snack-bar';
import { jest } from '@jest/globals';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { IAM_AUTH_TOKEN } from '@fe/tokens';
import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;

  const registerIamAuth = jest.fn<() => Promise<{ success: boolean; message?: string }>>();

  beforeEach(async () => {
    registerIamAuth.mockReset();
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [
        provideRouter([]),
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
        provideTranslateService(),
        { provide: IAM_AUTH_TOKEN, useValue: { registerIamAuth, emailCheck: async () => false } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function fill(password = 'Valid1234!') {
    component.registerCredentials.set({ email: 'test@example.com', password, confirmPassword: password });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('rejects nine characters before sending the request', async () => {
    await fill('Valid123!');
    expect(component.registerForm.password().errors()[0].message).toBe('REGISTER.passwordMinLength');
    expect(fixture.nativeElement.querySelector('[type=submit]').disabled).toBe(true);
    expect(registerIamAuth).not.toHaveBeenCalled();
  });

  it.each([
    { embedded: true, destination: '/' },
    { embedded: false, destination: '/auth/login' },
  ])('submits once and returns to $destination after success', async ({ embedded, destination }) => {
    fixture.componentRef.setInput('embedded', embedded);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    registerIamAuth.mockResolvedValue({ success: true, message: 'OK' });
    await fill();
    const button = fixture.nativeElement.querySelector('[type=submit]');
    button.click();
    button.click();
    await fixture.whenStable();
    expect(registerIamAuth).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([destination]);
    expect(localStorage.getItem('register-draft')).toBeNull();
  });

  it('returns to welcome when embedded registration is cancelled', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentRef.setInput('embedded', true);
    component.cancel();
    expect(navigate).toHaveBeenCalledWith(['/']);
    expect(registerIamAuth).not.toHaveBeenCalled();
  });

  it('shows an error and allows retry after refusal or network failure', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    registerIamAuth.mockResolvedValueOnce({ success: false }).mockRejectedValueOnce(new Error());
    await fill();
    for (let attempt = 1; attempt <= 2; attempt++) {
      await component.submitForm();
      fixture.detectChanges();
      expect(registerIamAuth).toHaveBeenCalledTimes(attempt);
      expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[type=submit]').disabled).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    }
  });
});
