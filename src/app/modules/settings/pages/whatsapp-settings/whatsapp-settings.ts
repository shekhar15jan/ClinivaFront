import { Component, OnInit, inject, signal } from '@angular/core';
import { SettingService, WhatsAppSettings } from '../../../../core/services/setting.service';
import { ToastService } from '../../../../shared/components/toast/toast.service';

/**
 * Clinic-wide sign-in and message choices (T2, T1). The second sign-in code works now: it goes by e-mail, and by
 * WhatsApp once CodeAtCloud has connected WhatsApp. Appointment reminders by WhatsApp stay disabled until then.
 */
@Component({
  selector: 'app-whatsapp-settings',
  standalone: true,
  template: `
    <section id="sign-in-messages" class="bg-white rounded-2xl border border-outline-variant p-5 mt-6" aria-labelledby="sign-in-messages-title">
      <h2 id="sign-in-messages-title" class="text-lg font-semibold text-on-surface">Sign-in and messages</h2>
      <p class="text-sm text-on-surface-variant mt-1">Choices for the whole clinic.</p>

      @if (loading()) {
        <p class="text-sm text-on-surface-variant mt-4">Loading...</p>
      } @else if (settings(); as s) {
        <div class="mt-4 space-y-4">
          <label class="flex items-start gap-3">
            <input id="second-step-toggle" type="checkbox" class="mt-1 h-5 w-5" [checked]="secondStep()" (change)="secondStep.set($any($event.target).checked)" />
            <span>
              <span class="block text-sm font-medium text-on-surface">Ask everyone for a second code at sign-in</span>
              <span class="block text-xs text-on-surface-variant">
                After the emailed code, a second code is sent. It goes to WhatsApp when the person has a number on file and
                WhatsApp is connected; otherwise it is sent by email.
              </span>
            </span>
          </label>

          <label class="flex items-start gap-3" [class.opacity-60]="!s.available">
            <input id="reminders-toggle" type="checkbox" class="mt-1 h-5 w-5" [disabled]="!s.available"
              [checked]="reminders()" (change)="reminders.set($any($event.target).checked)" />
            <span>
              <span class="block text-sm font-medium text-on-surface">Send appointment reminders on WhatsApp</span>
              @if (!s.available) {
                <span id="reminders-unavailable" class="block text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-1 mt-1">
                  Not available yet. WhatsApp reminders switch on once CodeAtCloud has connected WhatsApp.
                </span>
              }
            </span>
          </label>

          @if (!s.available) {
            <p id="whatsapp-unavailable" class="text-xs text-on-surface-variant">WhatsApp is not connected on this platform yet, so codes are sent by email.</p>
          }

          <button type="button" id="sign-in-messages-save" (click)="save()" [disabled]="saving()"
            class="px-4 py-2 text-sm font-medium text-white bg-medical-blue rounded-lg disabled:opacity-50">Save choices</button>
        </div>
      } @else {
        <p id="sign-in-messages-error" role="alert" class="text-sm text-status-red mt-4">These choices could not be loaded. <button type="button" class="underline" (click)="load()">Try again</button></p>
      }
    </section>
  `,
})
export class WhatsAppSettingsComponent implements OnInit {
  private settingService = inject(SettingService);
  private toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly settings = signal<WhatsAppSettings | null>(null);
  readonly reminders = signal(false);
  readonly secondStep = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.settingService.getWhatsApp().subscribe({
      next: (response) => {
        const data = response.data;
        this.settings.set(data);
        this.reminders.set(!!data?.reminders);
        this.secondStep.set(!!data?.secondStep);
        this.loading.set(false);
      },
      error: () => {
        this.settings.set(null);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    // Reminders can only be on while WhatsApp is connected; the server refuses otherwise.
    const reminders = !!this.settings()?.available && this.reminders();
    this.saving.set(true);
    this.settingService.setWhatsApp(reminders, this.secondStep()).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.settings.set(response.data);
        this.toast.success('Sign-in and message choices saved');
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message || 'The choices could not be saved.');
      },
    });
  }
}
