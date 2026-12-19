import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { MySecurityPageComponent } from './my-security-page';
import { MyWhatsAppService } from './my-whatsapp.service';

describe('MySecurityPageComponent', () => {
  function create(get: unknown, save?: unknown) {
    const service = { get: vi.fn().mockReturnValue(get), save: vi.fn().mockReturnValue(save ?? of({ success: true, data: { number: '919822012345', secondStep: true, available: true } })) };
    TestBed.configureTestingModule({ providers: [{ provide: MyWhatsAppService, useValue: service }] });
    const fixture = TestBed.createComponent(MySecurityPageComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, service };
  }

  it('shows the saved number and choice', () => {
    const { component } = create(of({ success: true, data: { number: '919822012345', secondStep: true, available: true } }));
    expect(component.number).toBe('919822012345');
    expect(component.secondStep).toBe(true);
    expect(component.available()).toBe(true);
  });

  it('says so when WhatsApp is not switched on yet', () => {
    const { component, fixture } = create(of({ success: true, data: { number: '', secondStep: false, available: false } }));
    fixture.detectChanges();
    expect(component.available()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('#whatsapp-unavailable')).toBeTruthy();
  });

  it('saves the typed number and choice', () => {
    const { component, service } = create(of({ success: true, data: { number: '', secondStep: false, available: true } }));
    component.number = ' 98220 12345 ';
    component.secondStep = true;
    component.save();
    expect(service.save).toHaveBeenCalledWith('98220 12345', true);
    expect(component.message()).toBe('Saved.');
    expect(component.number).toBe('919822012345');
  });

  it('shows the server message when the number is refused', () => {
    const { component } = create(
      of({ success: true, data: { number: '', secondStep: false, available: true } }),
      throwError(() => ({ error: { message: 'Enter a valid mobile number.' } })));
    component.number = '12';
    component.save();
    expect(component.error()).toBe('Enter a valid mobile number.');
    expect(component.saving()).toBe(false);
  });
});
