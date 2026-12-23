import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MyWhatsAppService } from './my-whatsapp.service';

/** "My sign-in security": a person's own WhatsApp number and the optional second sign-in code sent there. */
@Component({
  selector: 'app-my-security-page',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="max-w-xl mx-auto p-4 space-y-4">
      <h1 class="text-xl font-semibold text-slate-900">My sign-in security</h1>
      <p class="text-sm text-slate-600">
        After the code we email you, we ask for a second code. It makes it much harder for anyone else to sign in as you. The code goes to your WhatsApp when you have added a number and WhatsApp is connected; until then it is sent by email.
      </p>

      @if (!available()) {
        <div id="whatsapp-unavailable" class="bg-amber-50 text-amber-950 rounded-lg px-3 py-2 text-sm" role="status">
          WhatsApp is not connected on this platform yet, so your second code is sent by email. Adding your number now moves the code to WhatsApp once CodeAtCloud connects it.
        </div>
      }
      @if (message()) {
        <div id="security-message" class="bg-emerald-50 text-emerald-900 rounded-lg px-3 py-2 text-sm" role="status">{{ message() }}</div>
      }
      @if (error()) {
        <div id="security-error" class="bg-red-50 text-red-800 rounded-lg px-3 py-2 text-sm" role="alert">{{ error() }}</div>
      }

      <label class="block text-sm font-medium text-slate-800" for="whatsapp-number">Your WhatsApp number</label>
      <input id="whatsapp-number" type="tel" inputmode="tel" autocomplete="tel" [(ngModel)]="number" placeholder="98220 12345"
        class="w-full rounded-lg border border-slate-300 px-3 py-3 text-base" />
      <p class="text-xs text-slate-600">Indian numbers need no country code. For other countries start with it, for example +971.</p>

      <label class="flex items-center gap-3 cursor-pointer py-1">
        <input id="whatsapp-second-step" type="checkbox" [(ngModel)]="secondStep" class="w-5 h-5 rounded border-slate-300" />
        <span class="text-sm text-slate-800">Ask for a WhatsApp code every time I sign in</span>
      </label>

      <button id="save-whatsapp" type="button" (click)="save()" [disabled]="saving()"
        class="w-full sm:w-auto bg-blue-700 text-white px-6 py-3 rounded-lg text-sm font-medium disabled:opacity-50">
        {{ saving() ? 'Saving...' : 'Save' }}
      </button>
    </div>
  `,
})
export class MySecurityPageComponent implements OnInit {
  private service = inject(MyWhatsAppService);

  number = '';
  secondStep = false;
  readonly available = signal(true);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.service.get().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.number = res.data.number;
          this.secondStep = res.data.secondStep;
          this.available.set(res.data.available);
        }
      },
      error: () => this.error.set('Your settings could not be loaded.'),
    });
  }

  save(): void {
    this.saving.set(true);
    this.message.set('');
    this.error.set('');
    this.service.save(this.number.trim(), this.secondStep).subscribe({
      next: (res) => {
        this.saving.set(false);
        if (res.success && res.data) {
          this.number = res.data.number;
          this.secondStep = res.data.secondStep;
          this.message.set('Saved.');
        } else {
          this.error.set(res.message || 'It could not be saved.');
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.message || 'It could not be saved.');
      },
    });
  }
}
