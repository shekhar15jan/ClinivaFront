import { TestBed } from '@angular/core/testing';
import { GenericLogin } from './generic-login';
import { AuthService } from '../../../core/services/auth.service';
import { TenantService } from '../../../core/services/tenant.service';
import { Router, ActivatedRoute } from '@angular/router';
import { ChangeDetectorRef } from '@angular/core';
import { TenantResolution } from '../../../core/models/tenant.model';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { User } from '../../../core/models/auth.model';

const mockResolution: TenantResolution = {
  tenant: {
    id: 't1',
    tenantId: 'test-hospital',
    name: 'Test Hospital',
    contactEmail: 'admin@test.com',
    status: 'ACTIVE',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    patientIdPrefix: 'PAT',
  },
  modules: [],
  subscription: {
    id: 's1',
    tenantId: 't1',
    productId: 'p1',
    planId: 'plan1',
    planName: 'Basic',
    status: 'ACTIVE',
    startDate: '2025-01-01',
    endDate: '2026-01-01',
    maxDoctors: 5,
    maxPatients: 100,
  },
};

function createGenericLogin() {
  const authStateSubject = new Subject<{ isAuthenticated: boolean; user: User | null }>();
  
  const resolveByCode = vi.fn();
  const setTenantResolution = vi.fn();
  const authSpy = { 
    setTenantResolution, 
    pendingEmail: null,
    authState$: authStateSubject.asObservable()
  };
  const tenantSpy = { resolveByCode };
  const routerSpy = { navigate: vi.fn() };
  const routeSpy = { snapshot: { queryParams: {} } };
  const cdrSpy = { markForCheck: vi.fn(), detectChanges: vi.fn() };

  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: authSpy },
      { provide: TenantService, useValue: tenantSpy },
      { provide: Router, useValue: routerSpy },
      { provide: ActivatedRoute, useValue: routeSpy },
      { provide: ChangeDetectorRef, useValue: cdrSpy },
    ],
  });

  const component = TestBed.runInInjectionContext(() => new GenericLogin());
  
  // Trigger ngOnInit manually since TestBed.runInInjectionContext doesn't call lifecycle hooks
  component.ngOnInit();
  
  return { component, authSpy, tenantSpy, routerSpy, authStateSubject, routeSpy };
}

describe('GenericLogin', () => {
  it('should create', () => {
    const { component } = createGenericLogin();
    expect(component).toBeTruthy();
  });

  it('should have initial state', () => {
    const { component } = createGenericLogin();
    expect(component.email).toBe('');
    expect(component.isLoading).toBe(false);
    expect(component.errorMessage).toBe('');
    expect(component.clinicCode).toBe('');
  });

  describe('resolveTenant', () => {
    it('asks for the clinic code first', () => {
      const { component, tenantSpy } = createGenericLogin();
      component.clinicCode = '  ';
      component.email = 'admin@test.com';
      component.resolveTenant();
      expect(component.errorMessage).toBe('Please enter your clinic code.');
      expect(tenantSpy.resolveByCode).not.toHaveBeenCalled();
    });

    it('rejects an email without @', () => {
      const { component } = createGenericLogin();
      component.clinicCode = 'test-hospital';
      component.email = 'notanemail';
      component.resolveTenant();
      expect(component.errorMessage).toBe('Please enter a valid email address.');
    });

    it('looks the clinic up by code (never by email) and shows loading', () => {
      const { component, tenantSpy } = createGenericLogin();
      const subject = new Subject<{ success: boolean; data: TenantResolution }>();
      tenantSpy.resolveByCode.mockReturnValue(subject);
      component.clinicCode = ' test-hospital ';
      component.email = 'admin@test.com';
      component.resolveTenant();
      expect(component.isLoading).toBe(true);
      expect(tenantSpy.resolveByCode).toHaveBeenCalledWith('test-hospital');
      subject.next({ success: true, data: mockResolution });
      expect(component.isLoading).toBe(false);
    });

    it('goes to the clinic sign-in page with the email remembered', () => {
      const { component, authSpy, routerSpy, tenantSpy } = createGenericLogin();
      tenantSpy.resolveByCode.mockReturnValue(of({ success: true, data: { ...mockResolution, tenant: { ...mockResolution.tenant, code: 'test-hospital' } } }));
      component.clinicCode = 'test-hospital';
      component.email = 'admin@test.com';
      component.resolveTenant();
      expect(authSpy.setTenantResolution).toHaveBeenCalled();
      expect(authSpy.pendingEmail).toBe('admin@test.com');
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/test-hospital/login']);
    });

    it('says the clinic was not found on 404', () => {
      const { component, tenantSpy } = createGenericLogin();
      tenantSpy.resolveByCode.mockReturnValue(throwError(() => ({ status: 404, error: {} })));
      component.clinicCode = 'nope';
      component.email = 'admin@test.com';
      component.resolveTenant();
      expect(component.errorMessage).toBe('We could not find that clinic. Check the clinic code.');
      expect(component.isLoading).toBe(false);
    });

    it('shows the server message on other errors', () => {
      const { component, tenantSpy } = createGenericLogin();
      tenantSpy.resolveByCode.mockReturnValue(throwError(() => ({ status: 429, error: { message: 'Too many attempts' } })));
      component.clinicCode = 'x';
      component.email = 'admin@test.com';
      component.resolveTenant();
      expect(component.errorMessage).toBe('Too many attempts');
    });
  });
});
