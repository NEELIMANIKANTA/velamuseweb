// Shapes from /api/v1/billing (see the server's BillingService / StudioPaymentService).

export type Audience = 'INDIVIDUAL' | 'SCHOOL';
export type Interval = 'MONTH' | 'YEAR';
export type SeatPricing = 'FLAT' | 'PER_SEAT';
export type SubStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'UNPAID' | 'CANCELED' | 'INCOMPLETE' | 'INCOMPLETE_EXPIRED' | 'PAUSED' | 'MANUAL';

export interface Plan {
  id: number;
  name: string;
  description?: string | null;
  audience: Audience;
  price: number;
  currency: string;
  interval: Interval;
  trialDays: number;
  seatPricing: SeatPricing | null;
  seatLimit: number | null;
  features: string[];
  featureLabels: string[];
  active: boolean;
  sortOrder: number;
  syncedToStripe: boolean;
}

export interface Sub {
  id: number;
  planId: number;
  planName: string;
  audience: Audience;
  status: SubStatus;
  seats?: number | null;
  currentPeriodEnd?: string | null;
  trialEnd?: string | null;
  cancelAtPeriodEnd: boolean;
  manual: boolean;
  canManageBilling: boolean;
  salonId?: number | null;
  salonName?: string | null;
  ownerUserId?: number | null;
  ownerName?: string | null;
  note?: string | null;
  createdAt?: string | null;
}

export interface BillingMe {
  required: boolean;
  exempt: boolean;
  active: boolean;
  source: 'EXEMPT' | 'INDIVIDUAL' | 'SCHOOL' | 'NONE';
  features: string[];
  individual: Sub | null;
  school: Sub | null;
  canManageSchool: boolean;
  salonId?: number | null;
  paymentsReady: boolean;
  plans: Plan[];
  schoolPlans: Plan[];
  seatsUsed?: number;
}

export interface Keys {
  publishableKey?: string | null;
  hasSecretKey: boolean;
  secretKeyHint?: string | null;
  hasWebhookSecret: boolean;
  webhookSecretHint?: string | null;
  mode: 'test' | 'live' | null;
  webhookUrl: string;
  webhookEvents: string[];
  updatedAt?: string | null;
}

export interface PlatformSettings extends Keys {
  subscriptionsRequired: boolean;
  graceDays: number;
  currency: string;
  features: Record<string, string>;
}

export type BookingMode = 'NONE' | 'DEPOSIT' | 'FULL';
export type DepositType = 'FIXED' | 'PERCENT';

export interface Studio extends Keys {
  salonId: number;
  salonName: string;
  salonType?: string | null;
  bookingMode: BookingMode;
  depositType: DepositType;
  depositValue?: number | null;
}

export interface KeyChanges {
  publishableKey?: string;
  secretKey?: string;
  webhookSecret?: string;
  clearSecretKey?: boolean;
  clearWebhookSecret?: boolean;
}

export interface TestResult {
  success: boolean;
  message: string;
  mode?: string | null;
}

export interface SalonBrief {
  salonId: number;
  name: string;
  salonType?: string | null;
  seatsUsed: number;
}

export interface PaymentStart {
  required: boolean;
  url?: string;
  amount?: number;
  expiresAt?: string;
  paid?: boolean;
}
