import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SettingService } from '../../../../core/services/setting.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { WhatsAppSettingsComponent } from './whatsapp-settings';

describe('WhatsAppSettingsComponent', () => {
  let setting: { getWhatsApp: ReturnType<typeof vi.fn>; setWhatsApp: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function create(available: boolean, saved = { reminders: false, secondStep: false, available }) {
    setting = {
      getWhatsApp: vi.fn().mockReturnValue(of({ success: true, data: { reminders: true, secondStep: false, available } })),
      setWhatsApp: vi.fn().mockReturnValue(of({ success: true, data: saved })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SettingService, useValue: setting },
        { provide: ToastService, useValue: toast },
      ],
    });
    const component = TestBed.runInInjectionContext(() => new WhatsAppSettingsComponent());
    component.ngOnInit();
    return component;
  }

  it('loads the clinic choices', () => {
    const component = create(false);
    expect(setting['getWhatsApp']).toHaveBeenCalled();
    expect(component.loading()).toBe(false);
    expect(component.secondStep()).toBe(false);
  });

  it('never turns reminders on while WhatsApp is not connected', () => {
    const component = create(false);
    component.reminders.set(true);
    component.secondStep.set(true);
    component.save();
    expect(setting['setWhatsApp']).toHaveBeenCalledWith(false, true);
  });

  it('saves reminders when WhatsApp is connected', () => {
    const component = create(true, { reminders: true, secondStep: true, available: true });
    component.reminders.set(true);
    component.secondStep.set(true);
    component.save();
    expect(setting['setWhatsApp']).toHaveBeenCalledWith(true, true);
    expect(toast.success).toHaveBeenCalled();
  });

  it('shows the server message when the choices cannot be saved', () => {
    const component = create(false);
    setting['setWhatsApp'].mockReturnValue(throwError(() => ({ error: { message: 'Not allowed' } })));
    component.save();
    expect(toast.error).toHaveBeenCalledWith('Not allowed');
    expect(component.saving()).toBe(false);
  });
});
