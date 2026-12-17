// Shared pieces for the manager / admin screens.
import { useState } from 'react';
import { useAccess } from '@/lib/access';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, RefreshCw } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { dateTime, parseYmd, shortDate } from '@/lib/format';
import type { User } from '@/lib/types';
import { Card, Field, Modal, Pill, useToast, type Tone } from '@/components/ui';
import './manager.css';

// ------------------------------------------------------------------ shapes

export interface SalonRow {
  salonId: number;
  name: string;
  salonType?: string;
  address?: string;
  timeZone?: string;
  active?: boolean;
  memberCount?: number;
}

export interface ScheduleDay {
  day: string;
  closed: boolean;
  open: string | null;
  close: string | null;
}

export interface Schedule {
  salonId: number;
  salonName?: string;
  timeZone?: string;
  hours: ScheduleDay[];
  chairs: number;
  studentDailyLimit: number;
  cancelWindowHours: number;
  updatedByName?: string | null;
  updatedAt?: string | null;
}

export interface Leave {
  id: number;
  userId: number;
  userName: string;
  role: string;
  salonId?: number;
  startDate: string;
  endDate: string;
  days: number;
  type: string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  decidedByName?: string | null;
  decisionNote?: string | null;
  mentorName?: string | null;
  bookingsAffected?: number;
}

export interface MentorBoard {
  salonId: number;
  students: { userId: number; fullName: string; mentorUserId: number | null; mentorName: string | null }[];
  stylists: { userId: number; fullName: string; licensed: boolean }[];
}

export interface StylistLite {
  userId: number;
  fullName: string;
  avatarUrl?: string | null;
  licensed: boolean;
}

export interface SupervisionItem {
  id: string;
  status: string;
  clientName?: string;
  service?: string;
  requestedByName?: string;
  requestedAt?: string;
}

export interface UserPage {
  users: User[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

// ------------------------------------------------------------------ helpers

export const isAdmin = (u: User | null | undefined) => u?.activeRole === 'ROLE_ADMIN';
export const isManager = (u: User | null | undefined) => u?.activeRole === 'ROLE_MANAGER';

/** Team list path for the current role (admin: "Users"). */
export const teamPath = (u: User | null | undefined) => (isAdmin(u) ? '/app/users' : '/app/team');

export const plural = (n: number, word: string, many = word + 's') => `${n} ${n === 1 ? word : many}`;

/** "Eastern time" etc., like the mobile app (null for zones it doesn't name). */
export function zoneTime(tz?: string | null): string | null {
  switch (tz) {
    case 'America/New_York':
      return 'Eastern time';
    case 'America/Chicago':
      return 'Central time';
    case 'America/Denver':
    case 'America/Phoenix':
      return 'Mountain time';
    case 'America/Los_Angeles':
      return 'Pacific time';
    default:
      return null;
  }
}

/** Today's date (yyyy-mm-dd) and time (HH:mm) in a salon's time zone. */
export function salonNow(tz?: string | null): { ymd: string; hhmm: string } {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now);
    const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '';
    return { ymd: `${p('year')}-${p('month')}-${p('day')}`, hhmm: `${p('hour')}:${p('minute')}` };
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return { ymd: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, hhmm: `${pad(now.getHours())}:${pad(now.getMinutes())}` };
  }
}

export const LEAVE_TYPES: Record<string, string> = { VACATION: 'Vacation', SICK: 'Sick', PERSONAL: 'Personal', OTHER: 'Other' };

export function leaveRange(l: Pick<Leave, 'startDate' | 'endDate' | 'days'>): string {
  if (!l.startDate || !l.endDate) return '';
  return l.startDate === l.endDate
    ? `${shortDate(parseYmd(l.startDate))} · 1 day`
    : `${shortDate(parseYmd(l.startDate))} – ${shortDate(parseYmd(l.endDate))} · ${l.days ?? 1} days`;
}

export function LeaveStatus({ status }: { status?: string }) {
  const map: Record<string, [string, Tone]> = {
    APPROVED: ['Approved', 'ok'],
    REJECTED: ['Rejected', 'danger'],
    CANCELLED: ['Cancelled', 'neutral'],
  };
  const [label, tone] = map[status ?? ''] ?? ['Waiting', 'warn'];
  return <Pill tone={tone}>{label}</Pill>;
}

export function licenseLabel(s?: string): [string, Tone] {
  switch (s) {
    case 'VERIFIED':
      return ['License verified', 'ok'];
    case 'PENDING':
      return ['License pending', 'warn'];
    case 'EXPIRED':
      return ['License expired', 'danger'];
    default:
      return ['No license', 'neutral'];
  }
}

// ------------------------------------------------------------------ salons

/** Active salons (admins pick one; managers have their own). */
export function useSalons(enabled = true) {
  return useQuery({
    queryKey: ['manager', 'salons'],
    queryFn: () => api.get<SalonRow[]>('/salons?active=true'),
    enabled,
    staleTime: 60_000,
  });
}

/**
 * Admins choose which salon a screen shows; managers always see their own.
 * Returns the chosen salon id (undefined while loading, null for "All salons").
 */
export function useSalonChoice(user: User | null, allowAll = false) {
  const admin = isAdmin(user);
  const salons = useSalons(admin);
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  let salonId: number | null | undefined;
  if (!admin) salonId = user?.salonId ?? null;
  else if (picked !== undefined) salonId = picked;
  else if (allowAll) salonId = null;
  else if (salons.data) salonId = user?.salonId ?? salons.data[0]?.salonId ?? null;
  else salonId = salons.isError ? user?.salonId ?? null : undefined;
  const picker = admin ? (
    <SalonPicker salons={salons.data ?? []} value={salonId ?? null} onChange={setPicked} allowAll={allowAll} loading={salons.isLoading} />
  ) : null;
  return { admin, salonId, picker, salons: salons.data ?? [] };
}

const SCHOOL_KEY = 'vela.adminSchool';
export const isSchoolType = (t?: string) => t === 'ACADEMY' || t === 'HYBRID';

/**
 * The admin's school picker for the school pages (Students, School dashboard, Tracker, Attendance, School rules).
 * Only schools are listed, and the choice is kept while moving between those pages. Others always see their own school.
 */
export function useSchoolChoice(user: User | null) {
  const admin = isAdmin(user);
  const salons = useSalons(admin);
  const schools = (salons.data ?? []).filter((s) => isSchoolType(s.salonType));
  const [picked, setPicked] = useState<number | null | undefined>(() => {
    const v = admin ? sessionStorage.getItem(SCHOOL_KEY) : null;
    return v ? Number(v) : undefined;
  });
  const choose = (v: number | null) => {
    setPicked(v);
    if (v == null) sessionStorage.removeItem(SCHOOL_KEY); else sessionStorage.setItem(SCHOOL_KEY, String(v));
  };
  let salonId: number | null | undefined;
  if (!admin) salonId = user?.salonId ?? null;
  else if (picked !== undefined && (!salons.data || schools.some((s) => s.salonId === picked))) salonId = picked;
  else if (salons.data) salonId = schools.find((s) => s.salonId === user?.salonId)?.salonId ?? schools[0]?.salonId ?? null;
  else salonId = salons.isError ? user?.salonId ?? null : undefined;
  const picker = admin ? (
    <SalonPicker salons={schools} value={salonId ?? null} onChange={choose} loading={salons.isLoading} label="School" />
  ) : null;
  return { admin, salonId, picker, salons: schools, noSchools: admin && !!salons.data && schools.length === 0 };
}

export function SalonPicker({
  salons, value, onChange, allowAll, loading, label = 'Salon',
}: { salons: SalonRow[]; value: number | null; onChange: (v: number | null) => void; allowAll?: boolean; loading?: boolean; label?: string }) {
  const word = label.toLowerCase();
  return (
    <div className="mgr-picker">
      <label htmlFor="mgr-salon" className="label">{label}</label>
      <select id="mgr-salon" className="select" value={value ?? ''} disabled={loading}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
        {allowAll && <option value="">All {word}s</option>}
        {!allowAll && value == null && <option value="">{loading ? `Loading ${word}s…` : `Choose a ${word}`}</option>}
        {salons.map((s) => (
          <option key={s.salonId} value={s.salonId}>{s.name}</option>
        ))}
      </select>
    </div>
  );
}

// ------------------------------------------------------------------ supervision queue

export function useSupervisionQueue() {
  const mayApprove = useAccess().can('CONSULT_APPROVE');
  return useQuery({
    queryKey: ['manager', 'supervision'],
    queryFn: () => api.get<SupervisionItem[]>('/consultations/supervision/pending'),
    retry: false,
    enabled: mayApprove,
  });
}

/** "Student consultations waiting for you": review opens the full review, or send it back with a note. */
export function SupervisionQueue({ showEmpty }: { showEmpty?: boolean }) {
  const q = useSupervisionQueue();
  const qc = useQueryClient();
  const toast = useToast();
  const [back, setBack] = useState<SupervisionItem | null>(null);
  const [note, setNote] = useState('');
  const sendBack = useMutation({
    mutationFn: () => api.post(`/consultations/${encodeURIComponent(back!.id)}/supervision/decision`, { approve: false, note: note.trim() }),
    onSuccess: () => {
      toast('Sent back to the student.');
      setBack(null);
      qc.invalidateQueries({ queryKey: ['manager'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  const items = q.data ?? [];
  if (q.isLoading || q.isError || q.fetchStatus === 'idle' && !q.data) return null;
  if (!items.length) {
    return showEmpty ? <p className="small muted">No student consultations are waiting for approval.</p> : null;
  }
  return (
    <Card className="mgr-supervision">
      <div className="row between">
        <div className="row">
          <GraduationCap size={20} style={{ color: 'var(--info)' }} aria-hidden="true" />
          <p className="bold">Consultations waiting for your approval ({items.length})</p>
        </div>
        <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label="Refresh" onClick={() => q.refetch()}>
          <RefreshCw size={16} />
        </button>
      </div>
      <p className="tiny muted" style={{ marginTop: 4 }}>
        Review the student's finished consultation (photos, assessment and AI results). You can correct it before approving; the client sees it only after you approve.
      </p>
      <div className="stack" style={{ marginTop: 12 }}>
        {items.map((it) => (
          <div key={it.id} className="mgr-sup-item">
            <div className="grow">
              <p className="bold small">{it.clientName ?? 'Client'} · {it.service ?? ''}</p>
              <p className="tiny muted">Student: {it.requestedByName ?? '-'}{it.requestedAt ? ` · ${dateTime(it.requestedAt)}` : ''}</p>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => { setNote(''); setBack(it); }}>Send back</button>
              <Link className="btn btn-primary btn-sm" to={`/app/consult/${encodeURIComponent(it.id)}/review`}>Review</Link>
            </div>
          </div>
        ))}
      </div>
      <Modal open={!!back} onClose={() => setBack(null)} title="What should the student change?"
        actions={<>
          <button className="btn btn-ghost" onClick={() => setBack(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={!note.trim() || sendBack.isPending} onClick={() => sendBack.mutate()}>
            {sendBack.isPending ? 'Sending…' : 'Send back'}
          </button>
        </>}>
        <Field label="Note for the student" htmlFor="sup-note" hint={`${note.length}/300`}>
          <textarea id="sup-note" className="textarea" maxLength={300} value={note} placeholder="e.g. Redo the elasticity test on the crown"
            onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </Card>
  );
}
