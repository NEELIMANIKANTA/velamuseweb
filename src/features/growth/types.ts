// Shapes returned by the profile, portfolio, messaging and import endpoints.

export interface Media { id: string; type: 'PHOTO' | 'VIDEO'; url: string }

export type Category = 'CLIENT' | 'MANNEQUIN' | 'ASSIGNMENT' | 'OTHER';
export type Consent = 'NOT_NEEDED' | 'NEEDED' | 'REQUESTED' | 'GIVEN' | 'DECLINED' | 'WITHDRAWN';

export interface Work {
  id: number;
  title: string;
  caption: string | null;
  serviceName: string | null;
  category: Category;
  before: Media | null;
  media: Media[];
  createdAt: string;
  visibility?: 'PRIVATE' | 'SHARED';
  consent?: Consent;
  consentMethod?: 'APP' | 'SIGNED' | null;
  consentClientName?: string | null;
  consentAt?: string | null;
  fromPracticeId?: number | null;
  shownOutside?: boolean;
  beforeMediaId?: string | null;
  mediaIds?: string[];
  ownerName?: string;
}

export interface ProProfile {
  userId: number;
  fullName: string;
  avatarUrl: string | null;
  salonId: number | null;
  salonName: string | null;
  student: boolean;
  licensed: boolean;
  bio: string | null;
  specialties: string[];
  listed?: boolean;
  canBeListed?: boolean;
  discoveryOn?: boolean;
  portfoliosOn?: boolean;
  shareUrl?: string | null;
  sharing?: boolean;
  standardSpecialties?: string[];
  distanceMiles?: number | null;
  salonAddress?: string | null;
  workCount?: number;
  coverUrl?: string | null;
  work?: Work[];
}

export interface MyPortfolio extends ProProfile { items: Work[] }

export const CATEGORY_LABEL: Record<Category, string> = {
  CLIENT: 'Client', MANNEQUIN: 'Mannequin', ASSIGNMENT: 'Assignment', OTHER: 'Other',
};
