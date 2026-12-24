import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { AuthResponse } from '../models/auth.model';
import { ApiResponse } from '../models/common.model';
import { TenantResolution } from '../models/tenant.model';
import { environment } from '../../../environments/environment';
import { EffectiveLicenseService } from './effective-license.service';
import { of } from 'rxjs';

describe('AuthService — Full Coverage', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let tenantContext: TenantContextService;
  const apiUrl = environment.apiUrl;

  const mockAuthData: AuthResponse = {
    token: 'access-token',
    refreshToken: 'refresh-token',
    user: { id: 'u1', email: 'test@test.com', role: 'ADMIN' },
    tenant: { id: 't1', name: 'Test Clinic', activeModules: [] },
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: EffectiveLicenseService, useValue: { loadLicense: () => of({}), clear: () => undefined, setLicenseFromTenantContext: () => undefined, seedModules: () => undefined } },
        AuthService, TenantContextService],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    tenantContext = TestBed.inject(TenantContextService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('setTenantResolution should call tenantContext.setTenantContext', () => {
    const spy = vi.spyOn(tenantContext, 'setTenantContext');
    const resolution: TenantResolution = {
      tenant: { id: 't1', name: 'Clinic' },
      modules: [{ id: 'm1', moduleCode: 'PATIENT', moduleName: 'Patient', status: 'ACTIVE', isCore: false }],
      subscription: { status: 'ACTIVE', planName: 'Clinic', endDate: '2027-01-01' },
    };
    service.setTenantResolution(resolution);
    expect(spy).toHaveBeenCalledWith(resolution.tenant, resolution.modules, resolution.subscription);
    spy.mockRestore();
  });

  describe('verifyOtp — normalization', () => {
    it('should normalize verifyOtp response', () => {
      service.verifyOtp({ email: 'test@test.com', otp: '123456' }).subscribe((res) => {
        expect(res.data?.token).toBe('access-token');
        expect(res.data?.user.email).toBe('test@test.com');
        expect(res.data?.tenant.name).toBe('Test Clinic');
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/verify-otp`);
      const rawResponse: ApiResponse<Record<string, unknown>> = {
        success: true,
        data: {
          token: 'access-token',
          refreshToken: 'refresh-token',
          user: { id: 'u1', email: 'test@test.com', role: 'ADMIN' },
          tenant: { id: 't1', name: 'Test Clinic', activeModules: [] },
        },
        message: '', timestamp: '', requestId: '',
      };
      req.flush(rawResponse);
    });

    it('should handle verifyOtp failure gracefully', () => {
      service.verifyOtp({ email: 'test@test.com', otp: 'wrong' }).subscribe((res) => {
        expect(res.success).toBe(false);
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/verify-otp`);
      req.flush({ success: false, data: null, message: 'Invalid OTP', timestamp: '', requestId: '' });
    });

    it('should handle missing tenant data in verifyOtp', () => {
      service.verifyOtp({ email: 'test@test.com', otp: '123456' }).subscribe((res) => {
        expect(res.data?.tenant.id).toBe('');
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/verify-otp`);
      req.flush({ success: true, data: { token: 't', refreshToken: 'r', user: { id: '1', email: 'e', role: 'A' } }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('login', () => {
    it('should POST login', () => {
      service.login('test@test.com', 'password').subscribe((res) => {
        expect(res.success).toBe(true);
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/login`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ email: 'test@test.com', password: 'password' });
      req.flush({ success: true, data: { requiresOtp: true, message: 'OTP sent' }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('login with clinic code (CLIN-R7-02)', () => {
    it('sends the clinic code so an email used at several clinics is resolved', () => {
      service.login('test@test.com', 'password', 'acme-clinic').subscribe();

      const req = httpMock.expectOne(`${apiUrl}/auth/login`);
      expect(req.request.body).toEqual({ email: 'test@test.com', password: 'password', tenantCode: 'acme-clinic' });
      req.flush({ success: true, data: { requiresOtp: true, message: 'OTP sent' }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('verifyPassword', () => {
    it('should POST verify-password', () => {
      service.verifyPassword('test@test.com', 'password').subscribe((res) => {
        expect(res.data?.success).toBe(true);
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/verify-password`);
      expect(req.request.method).toBe('POST');
      req.flush({ success: true, data: { success: true, requiresOtp: false, message: '' }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('register', () => {
    it('should POST register', () => {
      service.register({ email: 'new@test.com', tenantCode: 'test', role: 'DOCTOR' }).subscribe((res) => {
        expect(res.success).toBe(true);
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/register`);
      expect(req.request.method).toBe('POST');
      req.flush({ success: true, data: { message: 'Registered' }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('registration with an emailed code', () => {
    it('asks for the code first, then registers with it', () => {
      service.sendRegistrationCode({ email: 'new@test.com', tenantCode: 'test' }).subscribe();
      const first = httpMock.expectOne(`${apiUrl}/auth/register/send-code`);
      expect(first.request.method).toBe('POST');
      expect(first.request.body).toEqual({ email: 'new@test.com', tenantCode: 'test' });
      first.flush({ success: true, data: { message: 'sent' }, message: '', timestamp: '', requestId: '' });

      service.register({ email: 'new@test.com', tenantCode: 'test', role: 'PATIENT', otp: '123456' }).subscribe();
      const second = httpMock.expectOne(`${apiUrl}/auth/register`);
      expect(second.request.body.otp).toBe('123456');
      second.flush({ success: true, data: { message: 'ok' }, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('logout', () => {
    it('should clear state and POST logout', () => {
      service['setSession'](mockAuthData);
      expect(service.isLoggedIn()).toBe(true);

      service.logout();

      expect(service.isLoggedIn()).toBe(false);
      expect(service.getToken()).toBeNull();
      expect(service.currentUser()).toBeNull();

      // The refresh token is an HttpOnly cookie: the API revokes it from the cookie, the app never held it.
      const req = httpMock.expectOne(`${apiUrl}/auth/logout`);
      expect(req.request.body).toEqual({});
      expect(req.request.withCredentials).toBe(true);
      expect(localStorage.getItem('cliniva_signed_in')).toBeNull();
      req.flush({ success: true });
    });
  });

  describe('silentRefresh', () => {
    it('restores the session from the HttpOnly cookie after a reload, storing no token', async () => {
      localStorage.setItem('cliniva_signed_in', '1');
      // Tokens saved by older versions are removed, not used.
      localStorage.setItem('cliniva_access_token', 'stored-access');
      localStorage.setItem('cliniva_refresh_token', 'stored-refresh');

      const promise = service.silentRefresh();

      const refreshReq = httpMock.expectOne(`${apiUrl}/auth/refresh`);
      expect(refreshReq.request.body).toEqual({});
      expect(refreshReq.request.withCredentials).toBe(true);
      expect(localStorage.getItem('cliniva_access_token')).toBeNull();
      expect(localStorage.getItem('cliniva_refresh_token')).toBeNull();
      refreshReq.flush({
        success: true,
        data: {
          token: 'new-access',
          refreshToken: 'new-refresh',
          user: { id: 'u1', email: 'test@test.com', role: 'ADMIN' },
          tenant: { id: 't1', name: 'Test', activeModules: [] },
        },
        message: '', timestamp: '', requestId: '',
      });

      await promise;
      expect(service.isLoggedIn()).toBe(true);
      expect(service.getToken()).toBe('new-access');
      expect(Object.values({ ...localStorage }).join()).not.toContain('new-access');
    });

    it('should do nothing if no stored tokens', async () => {
      await service.silentRefresh();
      expect(service.isLoggedIn()).toBe(false);
    });

    it('should handle refresh failure gracefully', async () => {
      localStorage.setItem('cliniva_signed_in', '1');

      const promise = service.silentRefresh();

      const refreshReq = httpMock.expectOne(`${apiUrl}/auth/refresh`);
      refreshReq.flush({ success: false }, { status: 401, statusText: 'Unauthorized' });

      await promise;
      expect(service.isLoggedIn()).toBe(false);
      // No point retrying the cookie on the next page load.
      expect(localStorage.getItem('cliniva_signed_in')).toBeNull();
    });
  });

  describe('refreshToken', () => {
    it('should refresh and update session', () => {
      service['setSession'](mockAuthData);

      service.refreshToken().subscribe((token) => {
        expect(token).toBe('new-token');
        expect(service.getToken()).toBe('new-token');
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/refresh`);
      req.flush({
        success: true,
        data: {
          token: 'new-token',
          refreshToken: 'new-refresh',
          user: { id: 'u1', email: 'test@test.com', role: 'ADMIN' },
          tenant: { id: 't1', name: 'Test', activeModules: [] },
        },
        message: '', timestamp: '', requestId: '',
      });
    });

    it('should handle refresh failure', () => {
      service['setSession'](mockAuthData);

      service.refreshToken().subscribe({
        error: (err) => {
          expect(err.message).toBe('Session expired');
          expect(service.isLoggedIn()).toBe(false);
          expect(service.getToken()).toBeNull();
        },
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/refresh`);
      req.flush({ success: false }, { status: 401, statusText: 'Unauthorized' });
    });

    it('should throw on empty response (catches to Session expired)', () => {
      service['setSession'](mockAuthData);

      service.refreshToken().subscribe({
        error: (err) => {
          expect(err.message).toBe('Session expired');
        },
      });

      const req = httpMock.expectOne(`${apiUrl}/auth/refresh`);
      req.flush({ success: true, data: null, message: '', timestamp: '', requestId: '' });
    });
  });

  describe('signals', () => {
    it('should expose loginStep signal', () => {
      expect(service.loginStep()).toBe('credentials');
      service.loginStep.set('otp');
      expect(service.loginStep()).toBe('otp');
    });

    it('should expose currentUser$ observable and currentUser signal', () => {
      service['setSession'](mockAuthData);
      expect(service.currentUser()?.email).toBe('test@test.com');
      service.currentUser$.subscribe((u) => {
        expect(u?.email).toBe('test@test.com');
      }).unsubscribe();
    });

    it('should return currentUserValue from subject', () => {
      service['setSession'](mockAuthData);
      expect(service.currentUserValue?.email).toBe('test@test.com');
    });
  });

  describe('token storage', () => {
    it('keeps the access token in memory only and never writes a token to browser storage', () => {
      service['setSession'](mockAuthData);
      expect(service.getToken()).toBe(mockAuthData.token);
      const stored = Object.keys({ ...localStorage }).map((k) => localStorage.getItem(k)).join('|');
      expect(stored).not.toContain(mockAuthData.token);
      expect(stored).not.toContain(mockAuthData.refreshToken);
    });
  });
});
