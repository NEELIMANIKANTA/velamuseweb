// US display formats used across the app (same as the mobile app).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function usd(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: v % 1 === 0 ? 0 : 2 }).format(v);
}

/** "14:30" -> "2:30 PM" */
export function time12(hhmm: string | null | undefined): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':');
  const hour = Number(h);
  if (Number.isNaN(hour)) return hhmm;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${(m ?? '00').slice(0, 2)} ${hour >= 12 ? 'PM' : 'AM'}`;
}

/** yyyy-mm-dd (salon-local) as a Date at local midnight (no time-zone shift). */
export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function today(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

/** "Tue, Nov 10" */
export function shortDate(d: Date | string): string {
  const x = typeof d === 'string' ? (d.length === 10 ? parseYmd(d) : new Date(d)) : d;
  return `${DAYS[x.getDay()]}, ${MONTHS[x.getMonth()]} ${x.getDate()}`;
}

/** "Nov 10, 2026" */
export function longDate(d: Date | string | null | undefined): string {
  if (!d) return '';
  const x = typeof d === 'string' ? (d.length === 10 ? parseYmd(d) : new Date(d)) : d;
  if (Number.isNaN(x.getTime())) return '';
  return `${MONTHS[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}`;
}

export function monthShort(d: Date): string {
  return MONTHS[d.getMonth()];
}

export function weekdayShort(d: Date): string {
  return DAYS[d.getDay()];
}

/** "Nov 10, 2026, 2:30 PM" from an ISO timestamp. */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function minutesLabel(m: number | null | undefined): string {
  if (!m) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z').getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return longDate(new Date(t));
}

const ZONES: Record<string, string> = {
  'America/New_York': 'Eastern',
  'America/Chicago': 'Central',
  'America/Denver': 'Mountain',
  'America/Phoenix': 'Arizona',
  'America/Los_Angeles': 'Pacific',
  'America/Anchorage': 'Alaska',
  'Pacific/Honolulu': 'Hawaii',
};
export function zoneLabel(tz?: string | null): string {
  return (tz && ZONES[tz]) || 'salon time';
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

export const ROLE_LABEL: Record<string, string> = {
  ROLE_CLIENT: 'Client',
  ROLE_STYLIST: 'Stylist',
  ROLE_STUDENT: 'Student',
  ROLE_MANAGER: 'Salon manager',
  ROLE_ADMIN: 'Admin',
};
