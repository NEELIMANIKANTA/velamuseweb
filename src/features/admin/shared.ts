// Shapes, queries and small helpers shared by the admin screens.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** A salon as the admin sees it (GET /salons). */
export interface SalonRow {
  salonId: number;
  name: string;
  /** SALON, ACADEMY or HYBRID */
  salonType: string;
  address?: string | null;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  timeZone?: string | null;
  active: boolean;
  createdAt?: string;
  memberCount?: number;
}

/** AI settings from GET /ai/config. The server never sends the keys themselves. */
export interface AiConfig {
  provider: 'gemini' | 'openai' | string;
  geminiModel: string;
  openAiModel: string;
  multimodalEnabled: boolean;
  hasGeminiKey: boolean;
  hasOpenAiKey: boolean;
  /** "admin" (set in the app), "server" (server secrets) or "none" */
  geminiKeySource: string;
  openAiKeySource: string;
  /** false = staff write the consultation analysis themselves (all salons). */
  aiEnabled?: boolean;
  /** Salons where the AI is off. */
  disabledSalonIds?: number[];
}

export interface StorageHealth {
  store?: string;
  ok?: boolean;
  error?: string;
  millis?: number;
  maxUploadMb?: number;
}

/** One consultation as listed by GET /consultations (only the fields the admin overview uses). */
export interface ConsultationLite {
  id: string;
  clientName?: string | null;
  clientPhone?: string | null;
  salonId?: number | null;
  salonName?: string | null;
  stylistName?: string | null;
  service?: string | null;
  date?: string | null; // salon-local yyyy-mm-dd
  time?: string | null; // HH:mm
  status?: string | null; // Completed, In Progress, Needs Clarification
  assignedChairNumber?: number | null;
}

export const TYPE_LABEL: Record<string, string> = { SALON: 'Salon', ACADEMY: 'Academy', HYBRID: 'Hybrid' };

export const TYPE_OPTIONS = [
  { value: 'SALON', label: 'Salon Studio (Client Appointments & Stylist Workflow)' },
  { value: 'ACADEMY', label: 'Academy Campus (Classroom Education & Theory)' },
  { value: 'HYBRID', label: 'Hybrid Flagship (Both Salon Studio & Academy)' },
];

/** Same list and labels as the mobile app's salon editor, east to west. */
export const US_TIME_ZONES: { value: string; label: string }[] = [
  { value: 'America/New_York', label: 'Eastern (ET)' },
  { value: 'America/Chicago', label: 'Central (CT)' },
  { value: 'America/Denver', label: 'Mountain (MT)' },
  { value: 'America/Phoenix', label: 'Arizona (MST, no DST)' },
  { value: 'America/Los_Angeles', label: 'Pacific (PT)' },
  { value: 'America/Anchorage', label: 'Alaska (AKT)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii (HT)' },
];
export const DEFAULT_TIME_ZONE = 'America/New_York';

export function zoneName(tz?: string | null): string {
  return US_TIME_ZONES.find((z) => z.value === tz)?.label ?? tz ?? 'Eastern (ET)';
}

export const CHAIR_PRESETS = [4, 6, 8, 10, 12, 16, 20];
export const clampChairs = (n: number) => Math.min(32, Math.max(1, Math.round(n)));

// ------------------------------------------------------------------ queries

export function useSalons() {
  return useQuery({ queryKey: ['admin', 'salons'], queryFn: () => api.get<SalonRow[]>('/salons') });
}

/** Chair count per salon. Like the mobile app, a salon whose count can't be read shows 6. */
export function useChairCounts(salons: SalonRow[] | undefined) {
  const ids = (salons ?? []).map((s) => s.salonId);
  return useQuery({
    queryKey: ['admin', 'chairs', ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const counts = await Promise.all(
        ids.map((id) =>
          api
            .get<number>(`/consultations/chairs/count?salonId=${id}`)
            .then((n) => (typeof n === 'number' && n > 0 ? n : 6))
            .catch(() => 6),
        ),
      );
      const map: Record<number, number> = {};
      ids.forEach((id, i) => (map[id] = counts[i]));
      return map;
    },
  });
}

export const setChairCount = (salonId: number, count: number) =>
  api.put<number>(`/consultations/chairs/count?salonId=${salonId}`, { count: clampChairs(count) });

// ------------------------------------------------------------------ helpers

/** Google Maps link for a pin, or a search for the address when there is no pin yet. */
export function mapsUrl(lat?: number | null, lng?: number | null, address?: string | null): string | null {
  if (lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  if (address && address.trim()) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
  return null;
}

/** Video storage name without server folder paths. */
export function storageLabel(store?: string | null): string {
  if (!store) return 'Server video storage';
  if (/^local folder/i.test(store) || /[a-zA-Z]:\\|^\//.test(store)) return 'Server video storage';
  return store;
}

/** Removes file-system paths from a server error before showing it. */
export function scrubPaths(text?: string | null): string {
  if (!text) return '';
  return text.replace(/[a-zA-Z]:\\[^\s'",;)]*/g, '[server folder]').replace(/(^|\s)\/(?:[\w.-]+\/)+[\w.-]*/g, '$1[server folder]');
}

/** Today's date (yyyy-mm-dd) in a salon's time zone. */
export function todayIn(tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz || DEFAULT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

/** Client name, or phone when the name is blank or the generic walk-in label (same rule as the app). */
export function clientLabel(c: ConsultationLite): string {
  const name = (c.clientName ?? '').trim();
  const phone = (c.clientPhone ?? '').trim();
  if (name && name.toLowerCase() !== 'walk-in guest') return name;
  if (phone) return phone;
  return name || 'Walk-in Guest';
}

// ------------------------------------------------------------------ phone rules (same as the app's salon editor)

interface PhoneRule { country: string; min: number; max: number; example: string; requirement: string }

export const COUNTRY_CODES: { code: string; name: string }[] = [
  { code: '+1', name: 'US/CA (+1)' }, { code: '+44', name: 'UK (+44)' }, { code: '+91', name: 'IN (+91)' },
  { code: '+61', name: 'AU (+61)' }, { code: '+971', name: 'UAE (+971)' }, { code: '+33', name: 'FR (+33)' },
  { code: '+49', name: 'DE (+49)' }, { code: '+81', name: 'JP (+81)' }, { code: '+65', name: 'SG (+65)' },
  { code: '+39', name: 'IT (+39)' }, { code: '+34', name: 'ES (+34)' }, { code: '+52', name: 'MX (+52)' },
  { code: '+55', name: 'BR (+55)' }, { code: '+27', name: 'ZA (+27)' }, { code: '+82', name: 'KR (+82)' },
  { code: '+86', name: 'CN (+86)' }, { code: '+966', name: 'SA (+966)' }, { code: '+64', name: 'NZ (+64)' },
  { code: '+41', name: 'CH (+41)' }, { code: '+31', name: 'NL (+31)' },
];

const RULES: Record<string, PhoneRule> = {
  '+1': { country: 'US/Canada', min: 10, max: 10, example: '(310) 555-8352', requirement: '10 digits' },
  '+44': { country: 'United Kingdom', min: 10, max: 10, example: '7911 123456', requirement: '10 digits' },
  '+91': { country: 'India', min: 10, max: 10, example: '98765 43210', requirement: '10 digits (6-9)' },
  '+61': { country: 'Australia', min: 9, max: 9, example: '412 345 678', requirement: '9 digits' },
  '+971': { country: 'UAE', min: 9, max: 9, example: '50 123 4567', requirement: '9 digits' },
  '+33': { country: 'France', min: 9, max: 9, example: '6 12 34 56 78', requirement: '9 digits' },
  '+49': { country: 'Germany', min: 10, max: 11, example: '151 1234 5678', requirement: '10-11 digits' },
  '+81': { country: 'Japan', min: 10, max: 10, example: '90 1234 5678', requirement: '10 digits' },
  '+65': { country: 'Singapore', min: 8, max: 8, example: '8123 4567', requirement: '8 digits (6, 8, 9)' },
  '+39': { country: 'Italy', min: 9, max: 10, example: '320 123 4567', requirement: '9-10 digits' },
  '+34': { country: 'Spain', min: 9, max: 9, example: '612 345 678', requirement: '9 digits' },
  '+52': { country: 'Mexico', min: 10, max: 10, example: '55 1234 5678', requirement: '10 digits' },
  '+55': { country: 'Brazil', min: 10, max: 11, example: '11 98765 4321', requirement: '10-11 digits' },
  '+27': { country: 'South Africa', min: 9, max: 9, example: '71 123 4567', requirement: '9 digits' },
  '+82': { country: 'South Korea', min: 9, max: 10, example: '10 1234 5678', requirement: '9-10 digits' },
  '+86': { country: 'China', min: 11, max: 11, example: '138 1234 5678', requirement: '11 digits' },
  '+966': { country: 'Saudi Arabia', min: 9, max: 9, example: '50 123 4567', requirement: '9 digits' },
  '+64': { country: 'New Zealand', min: 8, max: 9, example: '21 123 4567', requirement: '8-9 digits' },
  '+41': { country: 'Switzerland', min: 9, max: 9, example: '78 123 45 67', requirement: '9 digits' },
  '+31': { country: 'Netherlands', min: 9, max: 9, example: '6 12345678', requirement: '9 digits' },
};

export const phoneRequirement = (code: string) => `Requires ${RULES[code]?.requirement ?? '7-15 digits'}`;
export const phoneExample = (code: string) => `e.g. ${RULES[code]?.example ?? '555-0199'}`;

/** Splits a stored phone ("+1 310 555 0144") into country code and the rest. Longest code wins. */
export function splitPhone(phone?: string | null): { code: string; rest: string } {
  const p = (phone ?? '').trim();
  if (p.startsWith('+')) {
    const match = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length).find((c) => {
      if (!p.startsWith(c.code)) return false;
      const next = p.charAt(c.code.length);
      return next === '' || !/\d/.test(next);
    });
    if (match) return { code: match.code, rest: p.slice(match.code.length).trim() };
  }
  return { code: '+1', rest: p };
}

function nationalDigits(raw: string, code: string): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  const codeDigits = code.replace(/\D/g, '');
  if ((trimmed.startsWith('+') && digits.startsWith(codeDigits)) || (digits.length > 10 && digits.startsWith(codeDigits))) {
    digits = digits.slice(codeDigits.length);
  }
  const rule = RULES[code];
  if (rule && digits.startsWith('0') && digits.length === rule.max + 1) digits = digits.slice(1);
  return digits;
}

/** Error text, or null when the number is fine. */
export function validatePhone(raw: string, code: string): string | null {
  if (!raw.trim()) return 'Contact telephone is required. Please enter a phone number.';
  if (!raw.replace(/\D/g, '')) return 'Contact telephone must contain valid numeric digits.';
  const digits = nationalDigits(raw, code);
  const rule = RULES[code];
  if (rule) {
    const n = digits.length;
    if (n < rule.min) {
      return rule.min === rule.max
        ? `${rule.country} (${code}) requires exactly ${rule.min} digits. You entered ${n} digit${n === 1 ? '' : 's'}.`
        : `${rule.country} (${code}) requires ${rule.min} to ${rule.max} digits. You entered ${n} digits.`;
    }
    if (n > rule.max) {
      return rule.min === rule.max
        ? `${rule.country} (${code}) allows at most ${rule.max} digits. You entered ${n} digits.`
        : `${rule.country} (${code}) allows ${rule.min} to ${rule.max} digits. You entered ${n} digits.`;
    }
    if (code === '+1' && /^[01]/.test(digits)) return 'US/Canada phone numbers cannot have an area code starting with 0 or 1.';
    if (code === '+91' && !/^[6-9]/.test(digits)) return 'Indian mobile numbers must start with 6, 7, 8, or 9.';
    if (code === '+65' && !/^[689]/.test(digits)) return 'Singapore phone numbers must start with 6, 8, or 9.';
    if (code === '+971' && !/^[2-9]/.test(digits)) return 'UAE phone numbers must start with 2 through 9.';
  } else if (digits.length < 7 || digits.length > 15) {
    return `Please enter a valid telephone number between 7 and 15 digits (entered: ${digits.length}).`;
  }
  return null;
}

/** "+1 (310) 555-0144" etc., the way the app saves it. */
export function formatPhone(raw: string, code: string): string {
  const d = nationalDigits(raw, code);
  if (code === '+1' && d.length === 10) return `${code} (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  if (code === '+91' && d.length === 10) return `${code} ${d.slice(0, 5)} ${d.slice(5)}`;
  if (code === '+44' && d.length === 10) return `${code} ${d.slice(0, 4)} ${d.slice(4)}`;
  if (code === '+971' && d.length === 9) return `${code} ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
  if (code === '+65' && d.length === 8) return `${code} ${d.slice(0, 4)} ${d.slice(4)}`;
  return `${code} ${d}`;
}
