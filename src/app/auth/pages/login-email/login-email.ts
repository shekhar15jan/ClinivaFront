import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-login-email',
  templateUrl: './login-email.html',
  styleUrl: './login-email.scss',
  imports: [FormsModule],
})
export class LoginEmail implements OnInit {
  private authService = inject(AuthService);
  private tenantContext = inject(TenantContextService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  email = '';
  // Backed by a signal: the app is zoneless, so a plain field changed in an HTTP callback never re-renders.
  private readonly _isLoading = signal<boolean>(false);
  get isLoading(): boolean { return this._isLoading(); }
  set isLoading(value: boolean) { this._isLoading.set(value); }

  // Backed by a signal: the app is zoneless, so a plain field changed in an HTTP callback never re-renders.
  private readonly _errorMessage = signal<string>('');
  get errorMessage(): string { return this._errorMessage(); }
  set errorMessage(value: string) { this._errorMessage.set(value); }

  // Backed by a signal: the app is zoneless, so a plain field changed in an HTTP callback never re-renders.
  private readonly _passwordChangeRequired = signal<boolean>(false);
  get passwordChangeRequired(): boolean { return this._passwordChangeRequired(); }
  set passwordChangeRequired(value: boolean) { this._passwordChangeRequired.set(value); }

  // Backed by a signal: the app is zoneless, so a plain field changed in an HTTP callback never re-renders.
  /** Signed out after a while without activity (automatic logoff); said, so it is not taken for an error. */
  readonly signedOutIdle = signal<boolean>(false);

  private readonly _passwordChanged = signal<boolean>(false);
  get passwordChanged(): boolean { return this._passwordChanged(); }
  set passwordChanged(value: boolean) { this._passwordChanged.set(value); }
  hospitalCode = '';

  /** The emailed code is the default; the password is an option beside it (the password is never kept after a try). */
  readonly mode = signal<'code' | 'password'>('code');
  password = '';

  ngOnInit(): void {
    // The sign-in page may be opened again once the clinic is looked up, which drops the address query; the idle
    // sign-out also leaves a one-time note in session storage so the notice still shows.
    let idleNote = false;
    try {
      // Kept until the person starts signing in: this page is created twice during the redirect, and the first copy
      // must not use the note up before the second one is shown.
      idleNote = sessionStorage.getItem('cliniva.signedOutIdle') === '1';
    } catch {
      // Storage blocked: only the address query can tell.
    }
    this.signedOutIdle.set(idleNote || this.route.snapshot?.queryParams?.['reason'] === 'idle');
    // (Read before the early returns below: when the clinic is not loaded yet the page redirects to itself and is reused.)
    this.hospitalCode = this.route.parent?.snapshot.params['hospitalCode'] || this.route.snapshot.params['hospitalCode'] || '';
    if (!this.hospitalCode) {
      this.router.navigate(['/login']);
      return;
    }
    const tenant = this.tenantContext.tenant();
    if (!tenant) {
      this.router.navigate([`/${this.hospitalCode}/login`]);
      return;
    }
    if (this.authService.pendingEmail) {
      this.email = this.authService.pendingEmail;
    }
    this.passwordChanged = this.route.snapshot?.queryParams?.['passwordChanged'] === '1';
  }

  goToRegister(): void {
    this.router.navigate([`/${this.hospitalCode}/register`]);
  }

  /** Opens the small form that asks the team to set the person up; the typed email is carried over. */
  goToRequestAccess(): void {
    this.authService.pendingEmail = this.email || this.authService.pendingEmail;
    this.router.navigate([`/${this.hospitalCode}/request-access`]);
  }

  goToChangePassword(): void {
    this.authService.pendingEmail = this.email || this.authService.pendingEmail;
    this.router.navigate([`/${this.hospitalCode}/change-password`]);
  }

  showPassword(): void {
    this.mode.set('password');
    this.errorMessage = '';
  }

  showCode(): void {
    this.mode.set('code');
    this.password = '';
    this.errorMessage = '';
  }

  onSubmit(): void {
    if (this.mode() === 'password') {
      this.signInWithPassword();
    } else {
      this.sendOtp();
    }
  }

  /** Checks the password; the server then sends the emailed code and the normal code step (and any WhatsApp step) follows. */
  signInWithPassword(): void {
    if (!this.email || !this.email.includes('@')) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }
    if (!this.password) {
      this.errorMessage = 'Please enter your password.';
      return;
    }
    try {
      sessionStorage.removeItem('cliniva.signedOutIdle');
    } catch {
      // Storage blocked: nothing to clear.
    }
    this.isLoading = true;
    this.errorMessage = '';
    this.passwordChangeRequired = false;

    this.authService
      .login(this.email, this.password, this.hospitalCode)
      .subscribe({
        next: () => {
          this.password = '';
          this.isLoading = false;
          this.authService.pendingEmail = this.email;
          this.authService.pendingTenantCode = this.hospitalCode;
          this.authService.loginStep.set('otp');
          this.router.navigate([`/${this.hospitalCode}/otp`]);
        },
        error: (err) => {
          this.password = '';
          this.errorMessage = err.error?.message || 'Sign-in failed. Please try again.';
          this.passwordChangeRequired = /password change required/i.test(this.errorMessage);
          this.isLoading = false;
        },
      });
  }

  sendOtp(): void {
    if (!this.email || !this.email.includes('@')) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }

    try {
      sessionStorage.removeItem('cliniva.signedOutIdle');
    } catch {
      // Storage blocked: nothing to clear.
    }
    this.isLoading = true;
    this.errorMessage = '';
    this.passwordChangeRequired = false;

    this.authService
      .sendOtp({ email: this.email, tenantCode: this.hospitalCode })
      .subscribe({
        next: () => {
          this.isLoading = false;
          this.authService.pendingEmail = this.email;
          this.authService.pendingTenantCode = this.hospitalCode;
          this.authService.loginStep.set('otp');
          this.router.navigate([`/${this.hospitalCode}/otp`]);
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Failed to send OTP. Please try again.';
          this.passwordChangeRequired = /password change required/i.test(this.errorMessage);
          this.isLoading = false;
        },
      });
  }
}
