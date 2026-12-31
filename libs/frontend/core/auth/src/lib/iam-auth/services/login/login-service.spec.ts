import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { jest } from '@jest/globals';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { User } from '@db/prisma';
import { ILoginResponse } from '@fe/models';
import { TokenStorageService } from '../token-storage/token-storage-service';
import { UserFetchService } from '../user-fetch/user-fetch-service';
import { UserStorageService } from '../user-storage/user-storage-service';
import { LoginService } from './login-service';

describe('LoginService', () => {
  let service: LoginService;
  let httpMock: HttpTestingController;
  let tokenStorage: jest.Mocked<TokenStorageService>;
  let userStorage: jest.Mocked<UserStorageService>;
  let userFetchService: jest.Mocked<UserFetchService>;

  const mockUser: Partial<User> = {
    id: '1',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
  };

  const mockLoginResponse: ILoginResponse = {
    accessToken: 'mock-jwt-token',
    refreshToken: 'mock-refresh-token',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    // Create spies for dependencies
    const tokenStorageSpy = { clearToken: jest.fn(), clearRefreshToken: jest.fn(), setToken: jest.fn(), setRefreshToken: jest.fn() };
    const userStorageSpy = { setUser: jest.fn() };
    const userFetchServiceSpy = {
      fetchUser: jest.fn<UserFetchService['fetchUser']>(),
      fetchUserOrganizations: jest.fn<UserFetchService['fetchUserOrganizations']>().mockResolvedValue(null),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        LoginService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TokenStorageService, useValue: tokenStorageSpy },
        { provide: UserStorageService, useValue: userStorageSpy },
        { provide: UserFetchService, useValue: userFetchServiceSpy },
      ],
    });

    service = TestBed.inject(LoginService);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService) as jest.Mocked<TokenStorageService>;
    userStorage = TestBed.inject(UserStorageService) as jest.Mocked<UserStorageService>;
    userFetchService = TestBed.inject(UserFetchService) as jest.Mocked<UserFetchService>;

    jest.spyOn(console, 'log').mockImplementation(() => undefined); // Suppress console logs
    jest.spyOn(console, 'error').mockImplementation(() => undefined); // Suppress console errors
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('renews the session through the IAM refresh endpoint', async () => {
    const result = service.refreshToken('previous');
    const req = httpMock.expectOne('api/authentication/refresh-tokens');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refreshToken: 'previous' });
    req.flush(mockLoginResponse);
    await result;
    expect(tokenStorage.setRefreshToken).toHaveBeenCalledWith(mockLoginResponse.refreshToken);
  });

  describe('login', () => {
    it('should login user successfully and fetch profile', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      userFetchService.fetchUser.mockReturnValue(Promise.resolve(mockUser as User));

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ email, password });
      req.flush(mockLoginResponse);

      const response = await loginPromise;

      expect(response).toEqual({ ...mockLoginResponse, user: mockUser, organizations: [] });
      expect(tokenStorage.setToken).toHaveBeenCalledWith('mock-jwt-token');
      expect(tokenStorage.setRefreshToken).toHaveBeenCalledWith(mockLoginResponse.refreshToken);
      expect(userFetchService.fetchUser).toHaveBeenCalled();
      expect(userStorage.setUser).toHaveBeenCalledWith(mockUser as User);
      expect(userFetchService.fetchUserOrganizations).toHaveBeenCalledWith(mockUser.id, mockUser);
    });

    it('should handle login without storing user if fetch returns null', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      userFetchService.fetchUser.mockReturnValue(Promise.resolve(null));

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      req.flush(mockLoginResponse);

      const response = await loginPromise;

      expect(response).toEqual({ ...mockLoginResponse, user: null, organizations: [] });
      expect(tokenStorage.setToken).toHaveBeenCalled();
      expect(tokenStorage.clearToken).toHaveBeenCalled();
      expect(tokenStorage.clearRefreshToken).toHaveBeenCalled();
      expect(userStorage.setUser).not.toHaveBeenCalled();
      expect(userFetchService.fetchUserOrganizations).not.toHaveBeenCalled();
    });

    it('should handle login error', async () => {
      const email = 'error@example.com';
      const password = 'wrongpassword';

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      req.error(new ProgressEvent('error'), { status: 401, statusText: 'Unauthorized' });

      try {
        await loginPromise;
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should set token before fetching user', async () => {
      const email = 'test@example.com';
      const password = 'password123';
      const callOrder: string[] = [];

      tokenStorage.setToken.mockImplementation(() => {
        callOrder.push('setToken');
      });

      userFetchService.fetchUser.mockImplementation(() => {
        callOrder.push('fetchUser');
        return Promise.resolve(mockUser as User);
      });

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      req.flush(mockLoginResponse);

      await loginPromise;

      expect(callOrder).toEqual(['setToken', 'fetchUser']);
    });

    it('should handle server error during login', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      req.error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });

      try {
        await loginPromise;
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });
  });

  describe('checkUserCredentials', () => {
    it('should return true for valid credentials', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      const checkPromise = service.checkUserCredentials(email, password);

      const req = httpMock.expectOne('/api/authentication/verify-password');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ email, password });
      req.flush({ valid: true });

      const result = await checkPromise;

      expect(result).toBe(true);
    });

    it('should return false for invalid credentials', async () => {
      const email = 'test@example.com';
      const password = 'wrongpassword';

      const checkPromise = service.checkUserCredentials(email, password);

      const req = httpMock.expectOne('/api/authentication/verify-password');
      req.flush({ valid: false });

      const result = await checkPromise;

      expect(result).toBe(false);
    });

    it('should return false on error', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      const checkPromise = service.checkUserCredentials(email, password);

      const req = httpMock.expectOne('/api/authentication/verify-password');
      req.error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });

      const result = await checkPromise;

      expect(result).toBe(false);
      expect(console.error).toHaveBeenCalled();
    });

    it('should send the email and password in the request body', async () => {
      const email = 'specific@example.com';
      const password = 'password123';

      const checkPromise = service.checkUserCredentials(email, password);

      const req = httpMock.expectOne('/api/authentication/verify-password');
      expect(req.request.body).toEqual({ email, password });
      req.flush({ valid: true });

      await checkPromise;
    });

    it('should handle network errors gracefully', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      const checkPromise = service.checkUserCredentials(email, password);

      const req = httpMock.expectOne('/api/authentication/verify-password');
      req.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

      const result = await checkPromise;

      expect(result).toBe(false);
    });
  });

  describe('API Endpoints', () => {
    it('should call correct login endpoint', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      userFetchService.fetchUser.mockReturnValue(Promise.resolve(mockUser as User));

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      expect(req.request.url).toBe('api/authentication/sign-in');
      req.flush(mockLoginResponse);

      await loginPromise;
    });

    it('should use POST method for login', async () => {
      const email = 'test@example.com';
      const password = 'password123';

      userFetchService.fetchUser.mockReturnValue(Promise.resolve(mockUser as User));

      const loginPromise = service.login(email, password);

      const req = httpMock.expectOne('api/authentication/sign-in');
      expect(req.request.method).toBe('POST');
      req.flush(mockLoginResponse);

      await loginPromise;
    });
  });
});
