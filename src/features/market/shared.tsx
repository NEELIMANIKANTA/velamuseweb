// The lesson marketplace: shared types, queries and small pieces (course card, cover, progress).
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Clock, GraduationCap, ListOrdered } from 'lucide-react';
import { api, serverUrl } from '@/lib/api';
import { Pill, type Tone } from '@/components/ui';
import './market.css';

// ------------------------------------------------------------------ types

export type Level = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type Access = 'FREE' | 'PLAN' | 'PAID';
export type CourseStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'SENT_BACK' | 'ARCHIVED';

export interface Category {
  id: number;
  name: string;
  parentId: number | null;
  active: boolean;
  sortOrder: number;
  subs?: Category[];
}

export interface Me {
  isAdmin: boolean;
  educatorStatus: 'APPLIED' | 'APPROVED' | 'DECLINED' | 'SUSPENDED' | null;
  educatorId: number | null;
  isPublisher: boolean;
  planIncludes: boolean;
  canBuyForSchool: boolean;
  canTeach: boolean;
  salonName: string | null;
  isStudent: boolean;
}

export interface MarketHome {
  me: Me;
  categories: Category[];
  levels: { value: Level; label: string }[];
  courseCount: number;
  myCourses: number;
  toReview?: number;
  applications?: number;
  newRequests?: number;
}

export interface CourseCard {
  id: number;
  title: string;
  summary: string | null;
  categoryId: number | null;
  category: string | null;
  subCategoryId: number | null;
  subCategory: string | null;
  level: Level | null;
  levelLabel: string | null;
  access: Access;
  accessLabel: string;
  price: number | null;
  educatorId: number | null;
  educatorName: string;
  steps: number;
  minutes: number;
  coverUrl: string | null;
  coverId: string | null;
  status: CourseStatus;
  statusLabel: string;
  canOpen?: boolean;
  accessReason?: string | null;
  progress?: { done: number; total: number; completed: boolean };
  // My courses
  source?: 'SELF' | 'ASSIGNED';
  assignedByName?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  // Teach / admin lists
  reviewNote?: string | null;
  learners?: number;
  sales?: number;
  createdByName?: string | null;
  // School
  assigned?: number;
  finished?: number;
  addedByName?: string | null;
}

export interface StepRow {
  id: number;
  position: number;
  title: string;
  hasVideo: boolean;
  minutes: number;
  files: number;
  hasText: boolean;
  preview: boolean;
  canOpen: boolean;
  done: boolean;
}

export interface EducatorBrief {
  id: number;
  displayName: string;
  headline: string | null;
  specialties: string | null;
}

export interface CourseDetail extends CourseCard {
  description: string | null;
  isOwner: boolean;
  stepList: StepRow[];
  enrolled: boolean;
  get: { bought: boolean; planIncludes: boolean; canBuy: boolean; canBuyForSchool: boolean; boughtForSchool: boolean };
  school?: { name: string | null; inAcademy: boolean; canAdd: boolean; canTeach: boolean };
  educator?: EducatorBrief;
}

export interface MediaFile {
  id: string;
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  streamPath: string;
}

export interface StepFull {
  id: number;
  position: number;
  title: string;
  preview: boolean;
  body: string | null;
  video: { id: string; durationSeconds: number | null; streamPath: string } | null;
  files: MediaFile[];
}

export interface Educator extends EducatorBrief {
  bio: string | null;
  website: string | null;
  userId?: number;
  email?: string;
  status?: 'APPLIED' | 'APPROVED' | 'DECLINED' | 'SUSPENDED';
  reviewNote?: string | null;
  answeredByName?: string | null;
  answeredAt?: string | null;
  createdAt?: string | null;
  payoutsReady?: boolean;
  hasStripeAccount?: boolean;
  feePercent?: number;
  ownFee?: number | null;
  courses?: number | CourseCard[];
  services?: number | Offer[];
}

export type OfferKind = 'LIVE_CLASS' | 'COACHING' | 'WORKSHOP' | 'OTHER';
export type OfferWhere = 'ONLINE' | 'IN_PERSON' | 'BOTH';

export interface Offer {
  id: number;
  title: string;
  description: string | null;
  kind: OfferKind;
  kindLabel: string;
  whereHeld: OfferWhere | null;
  whereLabel: string | null;
  city: string | null;
  price: number | null;
  priceNote: string | null;
  priceLabel: string;
  duration: string | null;
  active: boolean;
  educator?: EducatorBrief;
}

export interface OfferRequest {
  id: number;
  offerId: number;
  offerTitle: string;
  educatorName: string | null;
  fromName: string;
  fromBusiness: string | null;
  message: string;
  contact: string | null;
  preferredDate: string | null;
  status: 'NEW' | 'ANSWERED' | 'CLOSED';
  reply: string | null;
  createdAt: string;
  answeredAt: string | null;
}

export interface Sale {
  id: number;
  courseId: number;
  courseTitle: string;
  educatorName: string;
  buyerName: string;
  salonId: number | null;
  salonName: string | null;
  forLabel: string;
  status: 'PENDING' | 'PAID' | 'GIVEN' | 'CANCELED' | 'REFUNDED';
  statusLabel: string;
  amount: number | null;
  platformFee: number | null;
  educatorShare: number | null;
  paidOut: boolean;
  note?: string | null;
  createdAt: string;
  paidAt: string | null;
}

export const LEVELS: { value: Level; label: string }[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
];

export const ACCESS: { value: Access; label: string; hint: string }[] = [
  { value: 'FREE', label: 'Free', hint: 'Anyone in Vela Muse can take it.' },
  { value: 'PLAN', label: 'Included in a plan', hint: 'Open to people and schools whose plan includes Marketplace courses.' },
  { value: 'PAID', label: 'Paid', hint: 'Bought one at a time through Stripe.' },
];

export const OFFER_KINDS: { value: OfferKind; label: string }[] = [
  { value: 'LIVE_CLASS', label: 'Live class' },
  { value: 'COACHING', label: 'One-to-one coaching' },
  { value: 'WORKSHOP', label: 'Workshop' },
  { value: 'OTHER', label: 'Other' },
];

export const OFFER_WHERE: { value: OfferWhere; label: string }[] = [
  { value: 'ONLINE', label: 'Online' },
  { value: 'IN_PERSON', label: 'In person' },
  { value: 'BOTH', label: 'Online or in person' },
];

// ------------------------------------------------------------------ queries

export const MQK = ['market'] as const;

export const useMarketHome = () =>
  useQuery({ queryKey: [...MQK, 'home'], queryFn: () => api.get<MarketHome>('/market/home'), staleTime: 30_000 });

/** Builds a query string from the non-empty values. */
export function qs(params: Record<string, string | number | null | undefined>): string {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') u.set(k, String(v));
  });
  const s = u.toString();
  return s ? `?${s}` : '';
}

export const money = (n: number | null | undefined) => (n == null ? '—' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export function minutesLabel(m: number): string {
  if (!m) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

export function statusTone(s: CourseStatus | string): Tone {
  switch (s) {
    case 'PUBLISHED':
    case 'APPROVED':
    case 'PAID':
    case 'ANSWERED':
      return 'ok';
    case 'IN_REVIEW':
    case 'APPLIED':
    case 'NEW':
    case 'GIVEN':
      return 'info';
    case 'DRAFT':
    case 'PENDING':
      return 'warn';
    case 'SENT_BACK':
    case 'DECLINED':
    case 'SUSPENDED':
    case 'REFUNDED':
    case 'CANCELED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export const accessTone = (a: Access): Tone => (a === 'FREE' ? 'ok' : a === 'PLAN' ? 'info' : 'neutral');

// ------------------------------------------------------------------ pieces

export function Cover({ url, title, small }: { url: string | null; title: string; small?: boolean }) {
  return (
    <div className={`mk-cover${small ? ' small' : ''}`}>
      {url ? <img src={serverUrl(url)} alt="" loading="lazy" /> : <GraduationCap size={small ? 22 : 34} aria-hidden="true" />}
      <span className="sr-only">{title}</span>
    </div>
  );
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mk-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${done} of ${total} steps done`}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/** One course in a grid; opens its page. */
export function CourseTile({ c, to, extra }: { c: CourseCard; to?: string; extra?: React.ReactNode }) {
  return (
    <Link to={to ?? `/app/marketplace/${c.id}`} className="mk-tile card">
      <Cover url={c.coverUrl} title={c.title} />
      <div className="mk-tile-body">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Pill tone={accessTone(c.access)}>{c.accessLabel}</Pill>
          {c.levelLabel && <Pill>{c.levelLabel}</Pill>}
          {c.status !== 'PUBLISHED' && <Pill tone={statusTone(c.status)}>{c.statusLabel}</Pill>}
        </div>
        <p className="bold">{c.title}</p>
        {(c.category || c.subCategory) && <p className="tiny muted">{[c.category, c.subCategory].filter(Boolean).join(' › ')}</p>}
        <p className="tiny muted">By {c.educatorName}</p>
        <p className="tiny muted row" style={{ gap: 10 }}>
          <span className="row" style={{ gap: 4 }}><ListOrdered size={13} aria-hidden="true" /> {c.steps} {c.steps === 1 ? 'step' : 'steps'}</span>
          {c.minutes > 0 && <span className="row" style={{ gap: 4 }}><Clock size={13} aria-hidden="true" /> {minutesLabel(c.minutes)}</span>}
        </p>
        {c.progress && (
          <div className="stack" style={{ gap: 4 }}>
            <ProgressBar done={c.progress.done} total={c.progress.total} />
            <span className="tiny muted">{c.progress.completed ? 'Finished' : `${c.progress.done} of ${c.progress.total} done`}</span>
          </div>
        )}
        {extra}
      </div>
    </Link>
  );
}

export function CourseGrid({ list, empty, to, extra }: { list: CourseCard[]; empty?: React.ReactNode; to?: (c: CourseCard) => string; extra?: (c: CourseCard) => React.ReactNode }) {
  if (!list.length) return <>{empty ?? <p className="muted">No courses here yet.</p>}</>;
  return (
    <div className="mk-grid">
      {list.map((c) => <CourseTile key={c.id} c={c} to={to?.(c)} extra={extra?.(c)} />)}
    </div>
  );
}

export function EmptyIcon() {
  return <BookOpen size={28} aria-hidden="true" />;
}
