// Shapes returned by the VELA server. Most endpoints return plain JSON maps; these are the common ones.

export type Role = 'ROLE_CLIENT' | 'ROLE_STYLIST' | 'ROLE_STUDENT' | 'ROLE_MANAGER' | 'ROLE_ADMIN';

export interface User {
  userId: number;
  salonId?: number | null;
  salonName?: string | null;
  email: string;
  countryCode?: string | null;
  phone?: string | null;
  fullName: string;
  roles: Role[];
  activeRole: Role;
  authProvider?: string;
  avatarUrl?: string | null;
  verified?: boolean;
  licenseNumber?: string | null;
  licenseState?: string | null;
  licenseExpiry?: string | null;
  /** NONE, PENDING, VERIFIED or EXPIRED */
  licenseStatus?: string;
  licenseVerifiedAt?: string | null;
  /** Stylist whose consultations must be approved before signing (set by the manager). */
  needsApproval?: boolean;
  active?: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  expiresInMs: number;
  user: User;
}

export interface Service {
  id: number;
  name: string;
  category: string;
  description?: string;
  price: number;
  discountPrice?: number | null;
  durationMinutes: number;
  targetAudience?: string;
  salonId?: number | null;
  salonName?: string | null;
  stylistId?: number | null;
  stylistName?: string | null;
  createdByRole?: string;
  imageUrl?: string | null;
  rating?: number | null;
  reviewCount?: number;
  active: boolean;
  popular?: boolean;
  featured?: boolean;
  tags?: string[];
  rebookWeeks?: number | null;
  createdAt?: string;
}

export interface Category {
  id: number;
  name: string;
  description?: string;
  iconName?: string;
  displayOrder?: number;
  active?: boolean;
}

export interface Salon {
  salonId: number;
  name: string;
  address?: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  distanceMiles?: number | null;
  timeZone?: string;
  todayOpen?: string | null;
  todayClose?: string | null;
  openNow?: boolean;
  chairs?: number;
}

export type BookingStatus = 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface Booking {
  bookingId: string;
  serviceId: number;
  serviceName: string;
  /** What the client pays (after any member discount). */
  price: number;
  /** The menu price, when a member discount applied. */
  listPrice?: number | null;
  memberDiscountPercent?: number | null;
  durationMinutes: number;
  clientName: string;
  clientPhone?: string | null;
  salonId?: number | null;
  salonName?: string | null;
  stylistId?: number | null;
  stylistName?: string | null;
  bookingDate: string; // salon-local yyyy-mm-dd
  startTime: string; // HH:mm
  endTime: string;
  timeZone: string;
  startsAt: string; // ISO instant
  notes?: string | null;
  status: BookingStatus;
  noShow?: boolean;
  lateCancel?: boolean;
  cancelledAt?: string | null;
  cancelWindowHours?: number;
  lateCancelNow?: boolean;
  reviewed?: boolean;
  clientNoShows?: number;
  clientLateCancels?: number;
  /** Studio payment at booking: null (none asked), PENDING (time held while the client pays), PAID, EXPIRED (not paid in time). */
  /** AT_STUDIO: the client chose to pay at the studio (cash or card at the desk). */
  paymentStatus?: 'PENDING' | 'PAID' | 'EXPIRED' | 'AT_STUDIO' | null;
  amountDue?: number | null;
  /** How it was paid: CARD (online) or CASH (recorded by staff), and how much. */
  paymentMethod?: 'CARD' | 'CASH' | null;
  paidAmount?: number | null;
  /** Cash taken at the studio (all of it, or the rest after an online deposit). */
  cashAmount?: number | null;
  paidAt?: string | null;
  paymentExpiresAt?: string | null;
  /** A one-visit package (packageId) or a visit paid with a set of visits (packagePurchaseId, price 0). */
  packageId?: number | null;
  packagePurchaseId?: number | null;
  packageName?: string | null;
  /** Only on a new booking that is waiting for payment. */
  payment?: { required: boolean; url?: string; amount?: number; expiresAt?: string } | null;
  createdAt?: string;
}

export interface Review {
  id: number;
  serviceId: number;
  serviceName: string;
  clientName: string;
  rating: number;
  reviewText?: string;
  serviceDate?: string;
  stylistName?: string;
  salonName?: string;
  isVerifiedClient?: boolean;
  helpfulVotes: number;
  createdAt?: string;
}

export interface WaitlistSpot {
  id: number;
  serviceId: number;
  serviceName: string;
  salonId: number;
  salonName?: string;
  stylistId?: number | null;
  stylistName?: string | null;
  clientName?: string;
  date: string;
  status: 'WAITING' | 'OFFERED' | 'BOOKED' | 'LEFT' | 'CLOSED';
  offeredTime?: string | null;
}

export interface AppNotification {
  id: number;
  kind: string;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  createdAt?: string;
  /** The school or salon it's about (people in several schools see its name). */
  salonId?: number | null;
  salonName?: string | null;
}

export interface Device {
  deviceId: number;
  deviceUniqueId: string;
  deviceName?: string;
  deviceModel?: string;
  deviceType?: string;
  osVersion?: string;
  appVersion?: string;
  ipAddress?: string;
  active?: boolean;
  lastLoginAt?: string;
}

export type Json = Record<string, unknown>;
