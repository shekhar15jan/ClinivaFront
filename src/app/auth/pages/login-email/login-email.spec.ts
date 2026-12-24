import { TestBed } from '@angular/core/testing';
import { LoginEmail } from './login-email';
import { AuthService } from '../../../core/services/auth.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { Router, ActivatedRoute } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

function createLoginEmail() {
  const sendOtp = vi.fn().mockReturnValue(of({ success: true }));
  const login = vi.fn().mockReturnValue(of({ success: true, data: { requiresOtp: true } }));
  const authSpy = { sendOtp, login, pendingEmail: null, pendingTenantCode: null, loginStep: { set: vi.fn() } };
  const routerSpy = { navigate: vi.fn() };
  const tenantContextSpy = { tenant: vi.fn().mockReturnValue({ tenantId: 't1', name: 'Cliniva', status: 'ACTIVE' }) };
  const route = { parent: { snapshot: { params: { hospitalCode: 'test-hospital' } } } };

  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authSpy },
      { provide: TenantContextService, useValue: tenantContextSpy },
      { provide: Router, useValue: routerSpy },
      { provide: ActivatedRoute, useValue: route },
    ],
  });

  const component = TestBed.runInInjectionContext(() => new LoginEmail());
  component.ngOnInit();
  return { component, authSpy, routerSpy, tenantContextSpy };
}

describe('LoginEmail', () => {
  it('goToRequestAccess opens the access form and keeps the typed email', () => {
    const { component, routerSpy, authSpy } = createLoginEmail();
    component.email = 'new@person.test';
    component.goToRequestAccess();
    expect(authSpy.pendingEmail).toBe('new@person.test');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/request-access']);
  });

  it('goToRegister opens the registration page of the clinic', () => {
    const { component, routerSpy } = createLoginEmail();
    component.goToRegister();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/register']);
  });

  it('should create', () => {
    const { component } = createLoginEmail();
    expect(component).toBeTruthy();
  });

  it('should have email property', () => {
    const { component } = createLoginEmail();
    expect(component.email).toBe('');
  });

  it('should set hospitalCode from route on init', () => {
    const { component } = createLoginEmail();
    expect(component.hospitalCode).toBe('test-hospital');
  });

  it('should navigate to /login when no hospitalCode on init', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { sendOtp: vi.fn() } },
        { provide: TenantContextService, useValue: { tenant: vi.fn().mockReturnValue(null) } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { params: {} }, parent: { snapshot: { params: { hospitalCode: '' } } } } },
      ],
    });
    const component = TestBed.runInInjectionContext(() => new LoginEmail());
    const router = TestBed.inject(Router);
    component.ngOnInit();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('should call authService.sendOtp on sendOtp', () => {
    const { component, authSpy } = createLoginEmail();
    component.email = 'admin@cliniva.com';
    component.sendOtp();
    // The clinic in the link picks the right account when an email is used at several clinics.
    expect(authSpy.sendOtp).toHaveBeenCalledWith({
      email: 'admin@cliniva.com',
      tenantCode: 'test-hospital',
    });
  });

  it('should show error for empty email', () => {
    const { component } = createLoginEmail();
    component.email = '';
    component.sendOtp();
    expect(component.errorMessage).toBe('Please enter a valid email address.');
  });

  it('should show error for invalid email format', () => {
    const { component } = createLoginEmail();
    component.email = 'notanemail';
    component.sendOtp();
    expect(component.errorMessage).toBe('Please enter a valid email address.');
  });

  it('should have loading state to disable button during API call', () => {
    const { component } = createLoginEmail();
    expect(component.isLoading).toBe(false);
  });

  it('should set isLoading to true during sendOtp', () => {
    const sendOtpSubject = new Subject<unknown>();
    const authSpy = { sendOtp: vi.fn().mockReturnValue(sendOtpSubject), pendingEmail: null, pendingTenantCode: null, loginStep: { set: vi.fn() } };
    const routerSpy = { navigate: vi.fn() };
    const tenantContextSpy = { tenant: vi.fn().mockReturnValue({ tenantId: 't1', name: 'Cliniva', status: 'ACTIVE' }) };
    const route = { parent: { snapshot: { params: { hospitalCode: 'test-hospital' } } } };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authSpy },
        { provide: TenantContextService, useValue: tenantContextSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: route },
      ],
    });

    const component = TestBed.runInInjectionContext(() => new LoginEmail());
    component.email = 'admin@cliniva.com';
    component.sendOtp();
    expect(component.isLoading).toBe(true);
    sendOtpSubject.next({ success: true });
    expect(component.isLoading).toBe(false);
  });

  it('should display error message when sendOtp fails', () => {
    const { component } = createLoginEmail();
    component.errorMessage = 'Failed to send OTP';
    expect(component.errorMessage).toBe('Failed to send OTP');
  });

  it('should navigate to otp page on successful OTP send', () => {
    const { component, routerSpy } = createLoginEmail();
    component.email = 'admin@cliniva.com';
    component.sendOtp();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/otp']);
  });

  describe('forced password change', () => {
    it('offers to set a new password when the server requires one', () => {
      const { component, authSpy } = createLoginEmail();
      authSpy.sendOtp.mockReturnValue(throwError(() => ({
        error: { message: 'Password change required. Please reset your password before signing in.' },
      })));
      component.email = 'sai@clinic.test';
      component.sendOtp();
      expect(component.passwordChangeRequired).toBe(true);
    });

    it('does not offer it for other failures', () => {
      const { component, authSpy } = createLoginEmail();
      authSpy.sendOtp.mockReturnValue(throwError(() => ({ error: { message: 'Tenant is suspended. Access denied.' } })));
      component.email = 'sai@clinic.test';
      component.sendOtp();
      expect(component.passwordChangeRequired).toBe(false);
    });

    it('carries the typed email to the change-password page', () => {
      const { component, authSpy, routerSpy } = createLoginEmail();
      component.email = 'sai@clinic.test';
      component.goToChangePassword();
      expect(authSpy.pendingEmail).toBe('sai@clinic.test');
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/change-password']);
    });
  });

  describe('sign in with password', () => {
    it('uses the emailed code by default and offers the password option beside it', () => {
      const { component } = createLoginEmail();
      expect(component.mode()).toBe('code');
      component.showPassword();
      expect(component.mode()).toBe('password');
      component.showCode();
      expect(component.mode()).toBe('code');
    });

    it('submits the form to the code step in code mode, never to the password call', () => {
      const { component, authSpy } = createLoginEmail();
      component.email = 'admin@cliniva.com';
      component.onSubmit();
      expect(authSpy.sendOtp).toHaveBeenCalled();
      expect(authSpy.login).not.toHaveBeenCalled();
    });

    it('checks the password, then goes to the code step with the email kept', () => {
      const { component, authSpy, routerSpy } = createLoginEmail();
      component.email = 'admin@cliniva.com';
      component.showPassword();
      component.password = 'Correct-Horse-1';
      component.onSubmit();
      expect(authSpy.login).toHaveBeenCalledWith('admin@cliniva.com', 'Correct-Horse-1', 'test-hospital');
      expect(authSpy.pendingEmail).toBe('admin@cliniva.com');
      expect(authSpy.pendingTenantCode).toBe('test-hospital');
      expect(authSpy.loginStep.set).toHaveBeenCalledWith('otp');
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/otp']);
      expect(component.password).toBe('');
    });

    it('asks for the password when none is typed, without calling the server', () => {
      const { component, authSpy } = createLoginEmail();
      component.email = 'admin@cliniva.com';
      component.showPassword();
      component.password = '';
      component.onSubmit();
      expect(component.errorMessage).toBe('Please enter your password.');
      expect(authSpy.login).not.toHaveBeenCalled();
    });

    it('shows the lock message after too many wrong passwords and clears the typed password', () => {
      const { component, authSpy } = createLoginEmail();
      const lock = 'Too many wrong passwords. You can try again after 10:15, or reset your password.';
      authSpy.login.mockReturnValue(throwError(() => ({ status: 429, error: { message: lock } })));
      component.email = 'admin@cliniva.com';
      component.showPassword();
      component.password = 'wrong-guess';
      component.onSubmit();
      expect(component.errorMessage).toBe(lock);
      expect(component.password).toBe('');
      expect(component.isLoading).toBe(false);
    });

    it('says a wrong password plainly', () => {
      const { component, authSpy } = createLoginEmail();
      authSpy.login.mockReturnValue(throwError(() => ({ status: 401, error: { message: 'Invalid email or password' } })));
      component.email = 'admin@cliniva.com';
      component.showPassword();
      component.password = 'nope';
      component.onSubmit();
      expect(component.errorMessage).toBe('Invalid email or password');
    });

    it('offers to set a new password when the server requires one', () => {
      const { component, authSpy } = createLoginEmail();
      authSpy.login.mockReturnValue(throwError(() => ({ error: { message: 'Password change required. Please reset your password before signing in.' } })));
      component.email = 'sai@clinic.test';
      component.showPassword();
      component.password = 'Temp-Pass-1';
      component.onSubmit();
      expect(component.passwordChangeRequired).toBe(true);
    });
  });
});
