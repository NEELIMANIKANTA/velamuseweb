// Feature switches (GET /public/features): the admin's platform switches, or with a business what works there
// (its own switches and the platform's together), and the salon's "Mentor" / "Instructor" wording.
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import type { User } from './types';

export interface Features {
  studioDiscovery: boolean;
  booking: boolean;
  reviews: boolean;
  practiceMode: boolean;
  portfolios: boolean;
  /** Campaigns and automatic messages to clients (app, email, text, WhatsApp). */
  marketing: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

/** Everything on until the server answers (or when it can't be reached), so nothing flickers away. */
const ALL_ON: Features = { studioDiscovery: true, booking: true, reviews: true, practiceMode: true, portfolios: true, marketing: true };

export const FEATURES_KEY = ['features'] as const;

export const fetchFeatures = () => api.get<Features>('/public/features', { auth: false });

const fetchFor = (salonId: number) => api.get<Features>(`/public/features?salonId=${salonId}`, { auth: false });

/**
 * The switches, loaded once and kept for a while. Without a business: the platform's (for example whether
 * clients can browse studios). With one: what works at that business (booking, reviews, practice, portfolios).
 */
export function useFeatures(salonId?: number | null): Features {
  const sid = salonId != null && salonId > 0 ? salonId : null;
  const q = useQuery({
    queryKey: sid == null ? FEATURES_KEY : [...FEATURES_KEY, sid],
    queryFn: () => (sid == null ? fetchFeatures() : fetchFor(sid)),
    staleTime: 15 * 60_000, gcTime: 60 * 60_000, retry: 1,
  });
  return { ...ALL_ON, ...(q.data ?? {}) };
}

export const BOOKING_OFF_NOTE = "Booking isn't available online. Please contact the studio.";
export const DISCOVERY_OFF_NOTE = "Browsing studios isn't available right now. Please sign in, or contact your studio.";

/**
 * Must this person's consultations be approved before signing? Students always; a stylist when the manager
 * turned "needs approval" on for them (checked fresh, so a change applies without signing in again).
 */
export function useSupervised(): boolean {
  const { user } = useAuth();
  const stylist = user?.activeRole === 'ROLE_STYLIST';
  const me = useQuery({
    queryKey: ['me', 'needs-approval', user?.userId],
    queryFn: () => api.get<User>('/auth/me'),
    enabled: stylist,
    staleTime: 60_000,
  });
  if (user?.activeRole === 'ROLE_STUDENT') return true;
  return stylist && !!(me.data?.needsApproval ?? user?.needsApproval);
}

/** SALON, ACADEMY or HYBRID for one salon (GET /salons/{id}); null while loading or unknown. */
export function useSalonType(salonId: number | null | undefined): string | null {
  const q = useQuery({
    queryKey: ['salon-type', salonId],
    queryFn: () => api.get<{ salonType?: string | null }>(`/salons/${salonId}`),
    enabled: salonId != null && salonId > 0,
    staleTime: 30 * 60_000,
    retry: 1,
  });
  return q.data?.salonType ? q.data.salonType.toUpperCase() : null;
}

export const isSchool = (type: string | null | undefined) => type === 'ACADEMY' || type === 'HYBRID';

/**
 * Whether the academy and student menus make sense here: always at schools, and at a salon only when
 * it has students (apprentices). Until the salon type is known everything stays shown, so nothing flickers.
 */
export function useStudentFeatures(salonId: number | null | undefined): boolean {
  const type = useSalonType(salonId);
  const salon = type != null && !isSchool(type);
  const students = useQuery({
    queryKey: ['academy', 'has-students', salonId],
    queryFn: () => api.get<unknown[]>('/academy/students').catch(() => [] as unknown[]),
    enabled: salon,
    staleTime: 10 * 60_000,
  });
  if (!salon) return true;
  return students.data == null || students.data.length > 0;
}

/** Academies and hybrid studios call a student's guide an "Instructor"; salons say "Mentor". */
export function useMentorWords(salonId: number | null | undefined) {
  const school = isSchool(useSalonType(salonId));
  return {
    school,
    /** "Instructor" / "Mentor" */
    Mentor: school ? 'Instructor' : 'Mentor',
    /** "instructor" / "mentor" */
    mentor: school ? 'instructor' : 'mentor',
    /** "Instructor" / "Mentor stylist" */
    MentorStylist: school ? 'Instructor' : 'Mentor stylist',
    /** "instructor" / "mentor stylist" */
    mentorStylist: school ? 'instructor' : 'mentor stylist',
  };
}
