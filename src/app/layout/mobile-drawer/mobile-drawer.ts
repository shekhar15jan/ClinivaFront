import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { EffectiveLicenseService } from '../../core/services/effective-license.service';
import { AuthService } from '../../core/services/auth.service';
import { STAFF_NAV, canSee } from '../nav-items';
import { designation, displayName, initials } from '../../core/utils/user-display';

@Component({
  selector: 'app-mobile-drawer',
  template: `
    @if (isOpen) {
      <div class="fixed inset-0 z-50 md:hidden">
        <div
          class="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
          (click)="closed.emit()"
          (keydown.enter)="closed.emit()"
          role="presentation"
          tabindex="0"
        ></div>
        <div class="absolute left-0 top-0 h-full w-72 bg-surface shadow-2xl animate-slide-in-left">
          <div class="flex flex-col h-full">
            <div class="px-5 py-5 border-b border-outline-variant flex items-center justify-between">
              <div class="flex items-center gap-3">
                <div class="bg-primary p-1.5 rounded-lg">
                  <span class="material-symbols-outlined text-white text-[24px]">medical_services</span>
                </div>
                <h1 class="text-lg font-bold text-primary">Cliniva HMS</h1>
              </div>
              <button type="button" (click)="closed.emit()" aria-label="Close menu" class="p-1.5 text-on-surface-variant hover:bg-surface-container-high rounded-lg">
                <span class="material-symbols-outlined">close</span>
              </button>
            </div>

            <nav class="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
              @for (item of navItems; track item.route) {
                @if (isVisible(item)) {
                  <a
                    [routerLink]="item.route"
                    (click)="closed.emit()"
                    routerLinkActive="bg-primary/5 text-primary font-bold border-l-4 border-primary"
                    class="flex items-center gap-3 px-3 py-3 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors border-l-4 border-transparent"
                  >
                    <span class="material-symbols-outlined text-[22px]">{{ item.icon }}</span>
                    <span class="text-sm font-medium">{{ item.label }}</span>
                  </a>
                }
              }
              <!-- Help: guides for this role and the quick tour (same as the top bar and the desktop menu). -->
              <button id="drawer-help" type="button" (click)="openHelp()"
                class="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors border-l-4 border-transparent text-left">
                <span class="material-symbols-outlined text-[22px]">help</span>
                <span class="text-sm font-medium">Help</span>
              </button>
              <button id="drawer-my-security" type="button" (click)="openMySecurity()"
                class="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors border-l-4 border-transparent text-left">
                <span class="material-symbols-outlined text-[22px]">lock</span>
                <span class="text-sm font-medium">My sign-in security</span>
              </button>
            </nav>

            @if (authService.currentUser(); as user) {
              <div class="p-4 border-t border-outline-variant">
                <div class="flex items-center gap-3 mb-3">
                  <div class="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center text-primary font-bold uppercase">
                    {{ initialsOf(user) }}
                  </div>
                  <div class="flex-1 overflow-hidden">
                    <p class="text-sm font-medium text-on-surface truncate">{{ nameOf(user) }}</p>
                    <p class="text-xs text-slate-600 truncate">{{ designationOf(user) }}</p>
                  </div>
                </div>
                <!-- Ends the session (it only went to a login address before, leaving the session alive on shared devices). -->
                <button
                  id="drawer-logout"
                  type="button"
                  (click)="logout()"
                  class="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-error border border-error/20 rounded-lg hover:bg-error/5 transition-colors"
                >
                  <span class="material-symbols-outlined text-[20px]">logout</span>
                  Logout
                </button>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    @keyframes slideInLeft {
      from { transform: translateX(-100%); }
      to { transform: translateX(0); }
    }
    .animate-slide-in-left {
      animation: slideInLeft 0.25s ease-out;
    }
  `],
  imports: [RouterLink, RouterLinkActive],
})
export class MobileDrawer {
  protected readonly nameOf = displayName;
  protected readonly designationOf = designation;
  protected readonly initialsOf = initials;
  private effectiveLicense = inject(EffectiveLicenseService);
  protected authService = inject(AuthService);
  private router = inject(Router);

  @Input() isOpen = false;
  @Output() closed = new EventEmitter<void>();

  readonly activeModules = this.effectiveLicense.activeModules;

  readonly navItems = STAFF_NAV;

  /** Help: staff at /:clinic/help, patients in their own portal. */
  openHelp(): void {
    const clinic = this.router.url.split('?')[0].split('/').filter(Boolean)[0] ?? '';
    const isPatient = this.authService.currentUserValue?.role === 'PATIENT';
    this.closed.emit();
    this.router.navigate(isPatient ? ['/', clinic, 'patient', 'help'] : ['/', clinic, 'help']);
  }

  /** The person's own WhatsApp number and second sign-in step: staff at /:clinic/my-security, patients in their portal. */
  openMySecurity(): void {
    const clinic = this.router.url.split('?')[0].split('/').filter(Boolean)[0] ?? '';
    const isPatient = this.authService.currentUserValue?.role === 'PATIENT';
    this.closed.emit();
    this.router.navigate(isPatient ? ['/', clinic, 'patient', 'my-security'] : ['/', clinic, 'my-security']);
  }

  /** Signs out for real: the server revokes the session and clears its cookie, as the desktop sidebar does. */
  logout(): void {
    this.closed.emit();
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  isVisible(item: (typeof STAFF_NAV)[number]): boolean {
    return canSee(item, this.authService.currentUserValue?.permissions ?? [], this.activeModules());
  }
}
