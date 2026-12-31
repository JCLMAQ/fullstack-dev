import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppStore } from '@fe/stores';
import { provideTranslateService } from '@ngx-translate/core';
import { isLocalLoginHost, Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: AppStore, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component.loginUser()).toEqual({ email: '', password: '' });
  });
});

describe('Local login hosts', () => {
  it.each(['localhost', '127.0.0.1', '[::1]', 'dev.localhost', 'admin.dev.localhost'])(
    'accepts %s', (hostname) => expect(isLocalLoginHost(hostname)).toBe(true),
  );
  it.each(['example.org', 'admin.dev.localhost.example.org', 'dev.localhost.test'])(
    'rejects %s', (hostname) => expect(isLocalLoginHost(hostname)).toBe(false),
  );
});
