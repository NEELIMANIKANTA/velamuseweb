// Shapes from /api/v1/billing (see the server's BillingService / StudioPaymentService).

/** CLIENT = optional client membership (platform-wide when salonId is null, else one studio's own). */
export type Audience = 'INDIVIDUAL' | 'SCHOOL' | 'CLIENT';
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
  /** Client memberships only: the studio selling it (null = Vela Muse, all studios). */
  salonId?: number | null;
  salonName?: string | null;
  discountPercent?: number | null;
  waiveDeposit?: boolean | null;
  bookAheadDays?: number | null;
  /** One perk per line. */
  perksText?: string | null;
  /** Ready-made perk lines ("20% off services", ...) plus perksText lines. */
  perks?: string[];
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
  /** Memberships: whose Stripe account bills it (null = platform). */
  accountSalonId?: number | null;
  accountSalonName?: string | null;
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
  /** Clients: their memberships, and the ones they can join. */
  memberships?: Sub[];
  clientPlans?: Plan[];
  studioPlans?: Plan[];
}

/** Best member perks at a studio (GET /billing/member-perks). */
export interface MemberPerks {
  discountPercent: number;
  waiveDeposit: boolean;
  bookAheadDays: number;
  memberships: string[];
}

/** What a client pays when booking (GET /billing/booking-preview). */
export interface BookingPreview {
  amount: number;
  required: boolean;
  deposit: boolean;
  listPrice?: number;
  memberPrice?: number;
  discountPercent?: number;
  depositWaived?: boolean;
  memberships?: string[];
  /** The studio also lets clients pay at the studio instead of paying online. */
  cashAllowed?: boolean;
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
  /** Clients may choose to pay cash at the studio instead (default on). */
  allowCash?: boolean;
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
