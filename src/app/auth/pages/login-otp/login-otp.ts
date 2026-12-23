import { Component, OnInit, inject, ViewChildren, QueryList, ElementRef, signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { FormsModule } from '@angular/forms';
import { homePathFor } from '../../../core/utils/route.util';

@Component({
  selector: 'app-login-otp',
  templateUrl: './login-otp.html',
  styleUrl: './login-otp.scss',
  imports: [FormsModule],
})
export class LoginOtp implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  @ViewChildren('otpInput') otpInputs!: QueryList<ElementRef<HTMLInputElement>>;

  digits: string[] = ['', '', '', '', '', ''];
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
  email = '';
  hospitalCode = '';
  /** Set when the emailed code was right and a WhatsApp code is now also needed. */
  private readonly _secondStepNumber = signal<string>('');
  get secondStepNumber(): string { return this._secondStepNumber(); }
  get awaitingSecondStep(): boolean { return this._secondStepNumber() !== ''; }
  /** WHATSAPP when the code went to WhatsApp, EMAIL otherwise (the e-mail fallback). */
  private readonly _secondStepChannel = signal<string>('EMAIL');
  get secondStepChannel(): string { return this._secondStepChannel(); }

  goToChangePassword(): void {
    this.router.navigate([`/${this.hospitalCode}/change-password`]);
  }

  ngOnInit(): void {
    this.email = this.authService.pendingEmail || '';
    this.hospitalCode = this.route.parent?.snapshot.params['hospitalCode'] || '';

    if (!this.email || !this.hospitalCode) {
      this.router.navigate([`/${this.hospitalCode || ''}/login`]);
    }
  }

  onDigitInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;

    if (value && index < 5) {
      this.otpInputs.toArray()[index + 1]?.nativeElement.focus();
    }
  }

  onKeyDown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && !this.digits[index] && index > 0) {
      this.otpInputs.toArray()[index - 1]?.nativeElement.focus();
    }
  }

  get otpCode(): string {
    return this.digits.join('');
  }

  verifyOtp(): void {
    if (this.otpCode.length !== 6) {
      this.errorMessage = 'Please enter the complete 6-digit OTP.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const second = this.awaitingSecondStep;
    const call = second
      ? this.authService.verifySecondStep({ email: this.email, code: this.otpCode, tenantCode: this.hospitalCode })
      : this.authService.verifyOtp({ email: this.email, otp: this.otpCode, tenantCode: this.hospitalCode });
    call
      .subscribe({
        next: (response) => {
          this.isLoading = false;
          const raw = response.data as unknown as { requiresSecondStep?: boolean; maskedNumber?: string; secondStepChannel?: string } | undefined;
          if (response.success && raw?.requiresSecondStep) {
            // The emailed code was right; now the second code (WhatsApp, or email when WhatsApp is not connected).
            this.digits = ['', '', '', '', '', ''];
            this._secondStepChannel.set(raw.secondStepChannel === 'WHATSAPP' ? 'WHATSAPP' : 'EMAIL');
            this._secondStepNumber.set(raw.maskedNumber || (this.secondStepChannel === 'WHATSAPP' ? 'your WhatsApp' : 'your email'));
            this.otpInputs?.first?.nativeElement.focus();
            return;
          }
          if (response.success && response.data) {
            // A patient goes to their own portal; staff to the clinic dashboard.
            this.router.navigate([homePathFor(response.data.user?.role, this.hospitalCode)]);
          }
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Invalid OTP. Please try again.';
          this.passwordChangeRequired = /password change required/i.test(this.errorMessage);
          this.isLoading = false;
        },
      });
  }

  resendOtp(): void {
    if (this.awaitingSecondStep) {
      // The WhatsApp code is sent again by signing in again with a new emailed code.
      this._secondStepNumber.set('');
      this.digits = ['', '', '', '', '', ''];
    }
    if (this.email && this.hospitalCode) {
      this.authService.sendOtp({ email: this.email, tenantCode: this.hospitalCode }).subscribe();
    }
  }

  goBack(): void {
    this.authService.loginStep.set('credentials');
    this.router.navigate([`/${this.hospitalCode}/login`]);
  }
}
