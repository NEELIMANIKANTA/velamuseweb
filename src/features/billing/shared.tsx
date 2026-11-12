import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, CreditCard } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Tone } from '@/components/ui';
import type { BillingMe, Plan, Sub } from './types';
import './billing.css';

export const BQK = {
  me: ['billing', 'me'] as const,
  settings: ['billing', 'settings'] as const,
  studios: ['billing', 'studios'] as const,
  plans: ['billing', 'plans', 'all'] as const,
  subs: ['billing', 'subscriptions'] as const,
  salons: ['billing', 'salons'] as const,
};

/** The signed-in person's plan (GET /billing/me). */
export function useBillingMe(enabled = true) {
  const { user } = useAuth();
  return useQuery({ queryKey: BQK.me, queryFn: () => api.get<BillingMe>('/billing/me'), enabled: enabled && !!user, staleTime: 60_000 });
}

/** Plans are required and this person has none (clients and admins never need one). */
export function planBlocked(me: BillingMe | undefined): boolean {
  return !!me && me.required && !me.active && !me.exempt;
}

/** Same wording as the server's 402 message. */
export function blockedMessage(student: boolean): string {
  return student
    ? "Your school's plan isn't active. Please ask your school to renew it."
    : 'You need an active plan to do this. Choose a plan under Your plan.';
}

/** Server timestamps are UTC without an offset. */
export function toDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso.length === 10 ? iso + 'T00:00:00Z' : iso + 'Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Nov 10, 2026" */
export function day(iso?: string | null): string {
  const d = toDate(iso);
  return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '';
}

/** "2:30 PM" (this browser's time) */
export function clock(iso?: string | null): string {
  const d = toDate(iso);
  return d ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
}

export function money(amount: number | null | undefined, currency = 'usd'): string {
  if (amount == null || Number.isNaN(amount)) return '';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency.toUpperCase()}`;
  }
}

/** "$29 / month", "$12 per seat / year" */
export function priceLabel(p: Plan): string {
  const per = p.interval === 'YEAR' ? 'year' : 'month';
  return `${money(p.price, p.currency)}${p.audience === 'SCHOOL' && p.seatPricing === 'PER_SEAT' ? ' per seat' : ''} / ${per}`;
}

export const AUDIENCE_LABEL: Record<string, string> = { INDIVIDUAL: 'Individual', SCHOOL: 'School', CLIENT: 'Client membership' };

/** Who a client membership is sold by. */
export function sellerLabel(p: { salonId?: number | null; salonName?: string | null }): string {
  return p.salonId == null ? 'Vela Muse · all studios' : p.salonName ?? 'One studio';
}

/** Perk lines for a client membership (server-made when present, else built from the fields). */
export function perksOf(p: Plan): string[] {
  if (p.perks?.length) return p.perks;
  const out: string[] = [];
  if (p.discountPercent) out.push(`${p.discountPercent}% off services`);
  if (p.waiveDeposit) out.push('No deposit when booking');
  if (p.bookAheadDays) out.push(`Book ${p.bookAheadDays} extra days ahead`);
  (p.perksText ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((x) => out.push(x));
  return out;
}

/** Ticked list (plan features or membership perks). */
export function TickList({ items, label }: { items: string[]; label: string }) {
  if (!items.length) return null;
  return (
    <ul className="bl-feats" aria-label={label}>
      {items.map((f, i) => (
        <li key={`${i}-${f}`}><Check size={16} aria-hidden="true" /> {f}</li>
      ))}
    </ul>
  );
}

/** Short label + tone + one plain sentence for a subscription. */
export function subStatus(s: Sub): { label: string; tone: Tone; line: string } {
  const end = day(s.currentPeriodEnd);
  switch (s.status) {
    case 'TRIALING':
      return { label: 'Free trial', tone: 'info', line: s.trialEnd ? `Free trial ends ${day(s.trialEnd)}.` : 'Free trial.' };
    case 'ACTIVE':
      return s.cancelAtPeriodEnd
        ? { label: 'Ending', tone: 'warn', line: end ? `Cancelled. You keep it until ${end}.` : 'Cancelled. It ends at the end of this period.' }
        : { label: 'Active', tone: 'ok', line: end ? `Renews ${end}.` : 'Active.' };
    case 'MANUAL':
      if (s.audience === 'CLIENT') return { label: 'Active', tone: 'ok', line: end ? `Given to you free. Ends ${end}.` : 'Given to you free. No end date.' };
      return { label: 'Active', tone: 'ok', line: end ? `Given by your admin. Ends ${end}.` : 'Given by your admin. No end date.' };
    case 'PAST_DUE':
      return { label: 'Payment problem', tone: 'danger', line: 'The last payment didn\'t go through. Update your card to keep your plan.' };
    case 'UNPAID':
      return { label: 'Payment problem', tone: 'danger', line: 'Payments failed, so the plan is paused. Update your card to turn it back on.' };
    case 'INCOMPLETE':
      return { label: 'Not finished', tone: 'warn', line: 'The first payment isn\'t finished yet.' };
    case 'PAUSED':
      return { label: 'Paused', tone: 'warn', line: 'This plan is paused.' };
    case 'CANCELED':
    case 'INCOMPLETE_EXPIRED':
    default:
      return { label: 'Ended', tone: 'neutral', line: end ? `Ended ${end}.` : 'This plan has ended.' };
  }
}

/** Small notice when plans are required and this person doesn't have one. Renders nothing otherwise. */
export function PlanBanner() {
  const { user } = useAuth();
  const me = useBillingMe();
  if (!planBlocked(me.data)) return null;
  const student = user?.activeRole === 'ROLE_STUDENT';
  return (
    <div className="banner warn bl-banner" role="status">
      <CreditCard size={18} aria-hidden="true" />
      <span className="grow">
        {student
          ? "Your school doesn't have an active plan, so you can't submit practice or start new consultations. Please ask your school."
          : "You don't have an active plan, so you can't start new consultations or run AI analysis."}
      </span>
      <Link to="/app/plan" className="btn btn-ghost btn-sm">
        {student ? 'See details' : 'See plans'}
      </Link>
    </div>
  );
}
