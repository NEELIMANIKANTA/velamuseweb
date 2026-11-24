// Shapes from /api/v1/home/banners, /api/v1/packages and /api/v1/public/home (see the server's HomeContent / Package services).

/** What a slide's button opens. */
export type LinkType = 'NONE' | 'SERVICE' | 'PACKAGE' | 'MEMBERSHIP' | 'BOOK' | 'URL' | 'PAGE' | 'CATEGORY';

/** Pages in the client app a slide can open (link type PAGE). */
export const SLIDE_PAGES: { value: string; label: string }[] = [
  { value: 'bookings', label: 'My bookings' },
  { value: 'journey', label: 'Hair journey' },
  { value: 'inspiration', label: 'Inspiration' },
  { value: 'packages', label: 'My packages' },
];

/** One picture slide at the top of Home. salonId null = every studio. */
export interface Slide {
  id: number;
  salonId: number | null;
  salonName?: string | null;
  title: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  buttonText?: string | null;
  linkType: LinkType;
  /** Service id, package id or an https link (depends on linkType). */
  linkValue?: string | null;
  startsOn?: string | null; // YYYY-MM-DD
  endsOn?: string | null;
  active: boolean;
  sortOrder: number;
  showingNow?: boolean;
  /** Manage list only: false for every-studio slides a manager can only look at. */
  canEdit?: boolean;
}

/** BUNDLE = one visit, several services. PREPAID = a set of visits bought upfront. */
export type PackageKind = 'BUNDLE' | 'PREPAID';

export interface PackageItem {
  serviceId: number;
  serviceName: string;
  quantity: number;
  durationMinutes?: number | null;
  price?: number | null;
  category?: string | null;
  imageUrl?: string | null;
  available?: boolean;
}

export interface Pkg {
  id: number;
  salonId: number | null;
  salonName?: string | null;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  kind: PackageKind;
  items: PackageItem[];
  price: number;
  regularPrice?: number | null;
  savings?: number | null;
  /** One-visit packages: total time. */
  durationMinutes?: number | null;
  /** Sets of visits: how many visits in total (1 for a one-visit package). */
  visits?: number | null;
  /** Sets of visits: days to use it after buying (null = no end). */
  validDays?: number | null;
  active: boolean;
  sortOrder: number;
  available?: boolean;
  /** Sets of visits the seller can sell by card. */
  canBuyOnline?: boolean;
  /** Manage list only: how many people have it. */
  purchases?: number;
  canEdit?: boolean;
}

export interface PublicHome {
  banners: Slide[];
  packages: Pkg[];
}

export interface Credit {
  serviceId: number;
  serviceName: string;
  left: number;
  total: number;
}

export type PurchaseStatus = 'ACTIVE' | 'USED_UP' | 'EXPIRED' | string;

/** A set of visits a client has (GET /packages/mine). */
export interface MyPackage {
  id: number;
  packageId: number;
  packageName: string;
  salonId: number | null;
  salonName?: string | null;
  status: PurchaseStatus;
  manual?: boolean;
  amountPaid?: number | null;
  paidAt?: string | null;
  expiresAt?: string | null;
  credits: Credit[];
  visitsLeft: number;
  visitsTotal: number;
}

/** Who has a set of visits (GET /packages/{id}/holders). */
export interface Holder {
  id: number;
  packageName?: string;
  clientName?: string | null;
  clientEmail?: string | null;
  status: PurchaseStatus;
  visitsLeft: number;
  visitsTotal: number;
  credits: Credit[];
  expiresAt?: string | null;
  manual?: boolean;
  paidAt?: string | null;
  amountPaid?: number | null;
  note?: string | null;
}
