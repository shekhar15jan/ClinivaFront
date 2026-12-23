export interface User {
  id: string;
  email: string;
  role: string;
  /** What the clinic calls the role: a custom role's name (e.g. "Senior nurse") or the built-in one. */
  roleName?: string;
  /** What the API lets this user do (e.g. BILLING, CLINICAL_VIEW); the screens offer only these. */
  permissions?: string[];
  profile?: Record<string, string>;
  tenantId?: string;
  tenantCode?: string;
}

/** Where the clinic stands at the end of its trial or term; `until` is the last day that state holds. */
export interface SubscriptionStateInfo {
  state: 'NORMAL' | 'TRIAL' | 'READ_ONLY' | 'LOCKED';
  until?: string | null;
}

export interface TenantInfo {
  id: string;
  tenantId?: string;
  name: string;
  logoUrl?: string;
  timezone?: string;
  activeModules: string[];
  /** The clinic's home currency; every amount is in its minor units. */
  currency?: string;
  /** Trial days left, read-only until, or locked; null for clinics without a subscription record. */
  subscription?: SubscriptionStateInfo | null;
}

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: User;
  tenant: TenantInfo;
}

/** The answer to the emailed code when the person (or the clinic) also asks for a WhatsApp code: no session yet. */
export interface SecondStepRequired {
  requiresSecondStep: true;
  /** Where the second code went: WhatsApp, or e-mail when WhatsApp is not connected. */
  secondStepChannel?: 'WHATSAPP' | 'EMAIL';
  /** The WhatsApp number the code went to, with all but the last two digits hidden. */
  maskedNumber: string;
}

export interface VerifySecondStepRequest {
  email: string;
  code: string;
  tenantCode?: string;
}

export type LoginStep = 'credentials' | 'otp';

/** `tenantCode`: the clinic in the sign-in link; picks the right account when an email is used at several clinics. */
export interface SendOtpRequest {
  email: string;
  tenantCode?: string;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
  tenantCode?: string;
}

export interface TenantResolutionRequest {
  email: string;
}
