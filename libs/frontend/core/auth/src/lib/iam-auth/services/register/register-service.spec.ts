import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { jest } from '@jest/globals';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IRegisterResponse } from '@fe/models';
import { RegisterService } from './register-service';

describe('RegisterService', () => {
  let service: RegisterService;
  let httpMock: HttpTestingController;

  const mockRegisterResponse: IRegisterResponse = {
    success: true,
    message: 'Registration successful',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        RegisterService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(RegisterService);
    httpMock = TestBed.inject(HttpTestingController);

    jest.spyOn(console, 'log').mockImplementation(() => undefined); // Suppress console logs
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('register', () => {
    it('retries once without the optional language when it alone fails validation', async () => {
      const url = '/api/authentication/register-extended';
      const result = service.register('new@example.com', 'Valid1234!', 'Valid1234!', 'fr');
      const first = httpMock.expectOne(url);
      expect(first.request.body.languageCode).toBe('fr');
      first.flush({ message: ['Language code must exist in the database'] },
        { status: 400, statusText: 'Bad Request' });
      await Promise.resolve();
      const retry = httpMock.expectOne(url);
      expect(retry.request.body).toEqual({
        email: 'new@example.com', password: 'Valid1234!', verifyPassword: 'Valid1234!',
      });
      retry.flush(mockRegisterResponse);
      await expect(result).resolves.toEqual(mockRegisterResponse);
    });

    it('does not retry when other fields also fail validation', async () => {
      const result = service.register('invalid', 'short', 'short', 'fr');
      httpMock.expectOne('/api/authentication/register-extended').flush(
        { message: ['Language code must exist in the database', 'Please provide a valid email address'] },
        { status: 400, statusText: 'Bad Request' },
      );
      await expect(result).rejects.toMatchObject({ status: 400 });
    });


    it('should register a new user successfully', async () => {
      const email = 'newuser@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        email,
        password,
        verifyPassword: confirmPassword,
        languageCode: 'en',
      });
      req.flush(mockRegisterResponse);

      const response = await registerPromise;

      expect(response).toEqual(mockRegisterResponse);
    });

    it('should handle registration with different passwords', async () => {
      const email = 'test@example.com';
      const password = 'password123';
      const confirmPassword = 'password456';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      expect(req.request.body.verifyPassword).toBe(confirmPassword);
      req.flush(mockRegisterResponse);

      await registerPromise;
    });

    it('should handle registration error', async () => {
      const email = 'error@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      req.error(new ProgressEvent('error'), { status: 400, statusText: 'Bad Request' });

      try {
        await registerPromise;
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should handle email already exists error', async () => {
      const email = 'existing@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      req.error(new ProgressEvent('error'), { status: 409, statusText: 'Conflict' });

      try {
        await registerPromise;
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should handle server error during registration', async () => {
      const email = 'test@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      req.error(new ProgressEvent('error'), { status: 500, statusText: 'Internal Server Error' });

      try {
        await registerPromise;
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should send correct payload structure', async () => {
      const email = 'test@example.com';
      const password = 'securePassword123';
      const confirmPassword = 'securePassword123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');

      // Verify payload structure
      expect(req.request.body).toEqual({
        email: email,
        password: password,
        verifyPassword: confirmPassword,
        languageCode: 'en',
      });

      req.flush(mockRegisterResponse);

      await registerPromise;
    });
  });

  describe('API Endpoint', () => {
    it('should call the correct IAM endpoint', async () => {
      const email = 'test@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      expect(req.request.url).toBe('/api/authentication/register-extended');
      req.flush(mockRegisterResponse);

      await registerPromise;
    });

    it('should use POST method', async () => {
      const email = 'test@example.com';
      const password = 'password123';
      const confirmPassword = 'password123';

      const registerPromise = service.register(email, password, confirmPassword, 'en');

      const req = httpMock.expectOne('/api/authentication/register-extended');
      expect(req.request.method).toBe('POST');
      req.flush(mockRegisterResponse);

      await registerPromise;
    });
  });
});
