// Shapes and small helpers for the marketing screens (GET /marketing/*). Admins pass ?salonId= on every call.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Pill, type Tone } from '@/components/ui';

export type Channel = 'IN_APP' | 'EMAIL' | 'SMS' | 'WHATSAPP';
export const CHANNELS: Channel[] = ['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'];
export const CHANNEL_LABEL: Record<Channel, string> = { IN_APP: 'App', EMAIL: 'Email', SMS: 'Text', WHATSAPP: 'WhatsApp' };

export type Source = 'APP' | 'OWN' | 'DEFAULT' | 'SERVER' | 'NONE';
export const SOURCE_LABEL: Record<string, string> = {
  APP: 'Free, in the app', OWN: 'Your own keys', DEFAULT: "Vela Muse's account", SERVER: "Vela Muse's account", NONE: 'Not set up',
};

export interface Reach { clients: number; reach: Record<Channel, number> }

export interface Overview {
  salonId: number;
  salonName: string;
  featureOn: boolean;
  hasAddress: boolean;
  timeZone: string;
  channels: Record<Channel, { ready: boolean; source: Source; from?: string }>;
  audience: Reach;
}

export type Audience = 'ALL_CLIENTS' | 'LAPSED' | 'RECENT' | 'NEW_CLIENTS' | 'SERVICE' | 'BIRTHDAY_MONTH';
export const AUDIENCES: { value: Audience; label: string; weeks?: number }[] = [
  { value: 'ALL_CLIENTS', label: 'All clients' },
  { value: 'LAPSED', label: "Haven't visited for a while", weeks: 8 },
  { value: 'RECENT', label: 'Visited recently', weeks: 4 },
  { value: 'NEW_CLIENTS', label: 'New clients', weeks: 4 },
  { value: 'SERVICE', label: 'Had a service', weeks: 52 },
  { value: 'BIRTHDAY_MONTH', label: 'Birthday this month' },
];

export type Status = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED';
export const STATUS: Record<Status, [string, Tone]> = {
  DRAFT: ['Draft', 'neutral'], SCHEDULED: ['Scheduled', 'info'], SENDING: ['Sending', 'warn'], SENT: ['Sent', 'ok'], CANCELLED: ['Stopped', 'neutral'],
};
export const StatusPill = ({ s }: { s: Status }) => <Pill tone={STATUS[s]?.[1] ?? 'neutral'}>{STATUS[s]?.[0] ?? s}</Pill>;

export interface Counts { queued: number; sent: number; failed: number; skipped: number; opened: number }
export interface Stats extends Counts { byChannel: Partial<Record<Channel, Counts>> }

export interface Campaign {
  id: number;
  name: string;
  channels: Channel[];
  status: Status;
  audience: Audience;
  audienceWeeks: number | null;
  audienceServiceId?: number | null;
  audienceServiceName: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdByName: string | null;
  createdAt: string | null;
  stats: Stats;
  subject?: string | null;
  body?: string | null;
  shortBody?: string | null;
  bookButton?: boolean;
}

export interface RecipientRow {
  id: number;
  clientName: string;
  channel: Channel;
  status: 'QUEUED' | 'SENT' | 'FAILED' | 'SKIPPED';
  reason: string | null;
  sentAt: string | null;
  opened: boolean;
}

export type AutoKind = 'WE_MISS_YOU' | 'BIRTHDAY' | 'WELCOME';
export interface Automation {
  kind: AutoKind;
  name: string;
  enabled: boolean;
  channels: Channel[];
  subject: string | null;
  body: string | null;
  shortBody: string | null;
  bookButton: boolean;
  waitValue: number | null;
  stats: Stats | null;
  updatedAt: string | null;
  updatedBy?: string | null;
}

export interface TestResult { results: Partial<Record<Channel, { sent: boolean; message?: string }>> }

// ------------------------------------------------------------------ sending keys

export interface ProviderField {
  key: string;
  label: string;
  help: string | null;
  secret: boolean;
  required: boolean;
  placeholder: string | null;
  multiline: boolean;
  defaultValue: string | null;
}
export interface Provider { code: string; channel: 'SMS' | 'WHATSAPP'; name: string; description: string | null; adminOnly: boolean; fields: ProviderField[] }
export interface ProviderView {
  channel: 'SMS' | 'WHATSAPP';
  saved: null | {
    provider: string;
    enabled: boolean;
    settings: Record<string, string>;
    secretHints: Record<string, string>;
    updatedBy: string | null;
    updatedAt: string | null;
  };
  inUse: Source;
  ready: boolean;
  defaultAvailable?: boolean;
  providers: Provider[];
}

// ------------------------------------------------------------------ scope

/** Which business the screens work on: the manager's own, or the one the admin picked (sent as ?salonId=). */
export interface Scope {
  salonId: number;
  admin: boolean;
}

/** A /marketing path with the admin's ?salonId= added. */
export function url(scope: Scope, path: string, params?: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams();
  if (scope.admin) q.set('salonId', String(scope.salonId));
  for (const [k, v] of Object.entries(params ?? {})) if (v != null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return `${path}${s ? (path.includes('?') ? '&' : '?') + s : ''}`;
}

export const mk = (scope: Scope, ...rest: unknown[]) => ['marketing', scope.salonId, ...rest];

export function useOverview(scope: Scope) {
  return useQuery({ queryKey: mk(scope, 'overview'), queryFn: () => api.get<Overview>(url(scope, '/marketing/overview')) });
}

// ------------------------------------------------------------------ wording

export function audienceText(a: Audience, weeks: number | null | undefined, serviceName?: string | null) {
  const w = weeks ?? AUDIENCES.find((x) => x.value === a)?.weeks ?? 8;
  const wk = `${w} week${w === 1 ? '' : 's'}`;
  switch (a) {
    case 'LAPSED': return `No visit for ${wk}`;
    case 'RECENT': return `Visited in the last ${wk}`;
    case 'NEW_CLIENTS': return `First visit in the last ${wk}`;
    case 'SERVICE': return `Had ${serviceName ?? 'a service'} in the last ${wk}`;
    case 'BIRTHDAY_MONTH': return 'Birthday this month';
    default: return 'All clients';
  }
}

/** "Dec 20, 10:00 AM" from the business's local time "2026-12-20T10:00" (shown as it is, no time zone change). */
export function localText(s: string | null | undefined) {
  if (!s) return '';
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s);
  if (!m) return s;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** The placeholders a message may use, with what the preview shows for them. */
export const PLACEHOLDERS: { token: string; label: string }[] = [
  { token: '{{firstName}}', label: 'First name' },
  { token: '{{businessName}}', label: 'Business name' },
  { token: '{{bookLink}}', label: 'Booking link' },
];

export function fill(text: string | null | undefined, businessName: string) {
  return (text ?? '')
    .replace(/\{\{\s*firstName\s*\}\}/g, 'Alex')
    .replace(/\{\{\s*businessName\s*\}\}/g, businessName)
    .replace(/\{\{\s*bookLink\s*\}\}/g, 'velamuse.com/book');
}

/** Texts are cut into parts of 160 characters (70 with emoji or other special letters). */
export function textParts(s: string) {
  if (!s) return 0;
  // eslint-disable-next-line no-control-regex
  const plain = /^[\x00-\x7F£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/.test(s);
  const one = plain ? 160 : 70;
  const many = plain ? 153 : 67;
  return s.length <= one ? 1 : Math.ceil(s.length / many);
}
