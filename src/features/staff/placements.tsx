/*
 * Placements: a school's students working for a while at a partner salon, with a mentor there.
 * School side: partner salons, placing students, every placement with filters and Excel.
 * Salon side: partner requests, placed students (accept with a mentor), their hours and services there.
 * Mentor: their placed students. Student: "My placement" on My hours. Admin: everything, and direct links.
 */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Download, Handshake, LogIn, MapPin, Plus, Search, UserRound, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { downloadFile } from '@/lib/download';
import { useAuth } from '@/lib/auth';
import { Banner, Card, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Segmented, Stat, useToast, type Tone } from '@/components/ui';
import { isAdmin, isSchoolType, useSalons } from '../manager/shared';
import { monthDay } from './shared';

// ------------------------------------------------------------------ types

export interface PlacementRow {
  id: number;
  schoolId: number;
  schoolName: string;
  salonId: number;
  salonName: string;
  salonAddress: string | null;
  studentUserId: number;
  studentName: string;
  studentEmail: string | null;
  programme: string | null;
  startDate: string;
  endDate: string;
  days: string[];
  dayLabels: string;
  startTime: string;
  endTime: string;
  note: string | null;
  status: 'PROPOSED' | 'ACTIVE' | 'DECLINED' | 'ENDED';
  label: string;
  current: boolean;
  mentorUserId: number | null;
  mentorName: string | null;
  proposedByName: string | null;
  answeredByName: string | null;
  declineReason: string | null;
  endedByName: string | null;
  endedAt: string | null;
  endReason: string | null;
  hoursConfirmed: number;
  hoursWaiting: number;
  canAnswer?: boolean;
  canSetMentor?: boolean;
  canEnd?: boolean;
  canConfirm?: boolean;
  /** Student view only. */
  today?: boolean;
  canClockIn?: boolean;
}

interface PlacementDetailData extends PlacementRow {
  entries: { id: number; day: string; start: string | null; end: string | null; minutes: number; hours: number; status: string; note: string | null;
    confirmedByName: string | null; rejectReason: string | null; canConfirm: boolean }[];
  services: { id: number; service: string; setting: string; performedOn: string; quantity: number; status: string; note: string | null;
    confirmedByName: string | null; canConfirm: boolean }[];
  servicesConfirmed: number;
}

interface PartnerLink {
  id: number;
  schoolId: number;
  schoolName: string;
  salonId: number;
  salonName: string;
  status: 'REQUESTED' | 'ACTIVE' | 'DECLINED' | 'ENDED';
  label: string;
  side: 'school' | 'salon' | null;
  note: string | null;
  requestedByName: string | null;
  answeredByName: string | null;
  endedByName: string | null;
  currentPlacements: number;
  canAnswer: boolean;
  canEnd: boolean;
}

interface Partners {
  salonId: number | null;
  name: string | null;
  isSchool: boolean;
  canManage: boolean;
  links: PartnerLink[];
  canAsk: { salonId: number; name: string; address: string }[];
}

interface SchoolList {
  counts: Record<'CURRENT' | 'PAST' | 'ALL', number>;
  salons: { salonId: number; name: string }[];
  placements: PlacementRow[];
}

interface SalonList {
  canManage: boolean;
  waiting: number;
  counts: Record<'CURRENT' | 'PAST' | 'ALL', number>;
  placements: PlacementRow[];
}

export interface PlacementSummary { show: boolean; canManage: boolean; mentoring: number; waiting: number }

type Tab = 'CURRENT' | 'PAST' | 'ALL';
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const SHORT: Record<string, string> = { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat', SUNDAY: 'Sun' };

const TONE: Record<string, Tone> = {
  'Waiting for the salon': 'warn', Upcoming: 'info', 'On placement': 'ok', Finished: 'neutral', Declined: 'danger', Ended: 'neutral',
  Partners: 'ok',
};

const hrs = (n: number) => `${n % 1 === 0 ? n : n.toFixed(1)} h`;
const range = (p: Pick<PlacementRow, 'startDate' | 'endDate'>) => `${monthDay(p.startDate)} – ${monthDay(p.endDate)}`;
const when = (p: PlacementRow) => `${p.dayLabels}, ${p.startTime}–${p.endTime}`;

export function usePlacementSummary(enabled: boolean) {
  return useQuery({
    queryKey: ['placements', 'summary'],
    queryFn: () => api.get<PlacementSummary>('/placements/summary'),
    enabled,
    staleTime: 60_000,
  });
}

// ------------------------------------------------------------------ the page

export function Placements() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const partners = useQuery({ queryKey: ['placements', 'partners'], queryFn: () => api.get<Partners>('/placements/partners') });
  const summary = usePlacementSummary(true);
  const p = partners.data;
  const manage = !!p?.canManage;
  const schoolSide = admin || (!!p?.isSchool && manage);
  return (
    <>
      <PageHeader eyebrow="Students" title="Placements"
        sub={admin ? 'Every partner link between schools and salons, and every student placement.'
          : p?.isSchool ? 'Place students at partner salons. Their hours there count toward the school, marked with the salon.'
            : 'Students from partner schools who work with you for a while. You confirm their hours and services here.'} />
      <Load q={partners}>
        {(d) => (
          <div className="stack-lg">
            {schoolSide && <SchoolPlacements admin={admin} partners={d} />}
            {!admin && (!d.isSchool || (summary.data?.mentoring ?? 0) > 0 || d.links.some((l) => l.side === 'salon')) && <SalonPlacements />}
            {(manage || admin) && <PartnersSection d={d} admin={admin} />}
          </div>
        )}
      </Load>
    </>
  );
}

// ------------------------------------------------------------------ school side

function SchoolPlacements({ admin, partners }: { admin: boolean; partners: Partners }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('CURRENT');
  const [salon, setSalon] = useState<number | ''>('');
  const [q, setQ] = useState('');
  const [placing, setPlacing] = useState(false);
  const params = new URLSearchParams({ status: tab });
  if (salon !== '') params.set('salonId', String(salon));
  if (q.trim()) params.set('q', q.trim());
  const list = useQuery({ queryKey: ['placements', 'school', params.toString()], queryFn: () => api.get<SchoolList>(`/placements/school?${params}`) });
  const active = partners.links.filter((l) => l.side === 'school' && l.status === 'ACTIVE');
  const [exporting, setExporting] = useState(false);
  const exportXlsx = async () => {
    setExporting(true);
    try {
      await downloadFile(`/placements/school/export?${params}`, 'vela-placements.xlsx');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setExporting(false);
    }
  };
  return (
    <Section title={admin ? 'All placements' : 'Placed students'} count={list.data?.counts[tab]}
      action={
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" disabled={exporting} onClick={exportXlsx}><Download size={16} /> {exporting ? 'Exporting…' : 'Export to Excel'}</button>
          {!admin && <button className="btn btn-primary btn-sm" disabled={active.length === 0} title={active.length === 0 ? 'Ask a salon to be a partner first' : undefined}
            onClick={() => setPlacing(true)}><Plus size={16} /> Place a student</button>}
        </div>
      }>
      <div className="stack">
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <Segmented label="Show" value={tab} onChange={setTab} options={[
            { value: 'CURRENT', label: `Current${list.data ? ` (${list.data.counts.CURRENT})` : ''}` },
            { value: 'PAST', label: `Past${list.data ? ` (${list.data.counts.PAST})` : ''}` },
            { value: 'ALL', label: 'All' },
          ]} />
          <select className="select" aria-label="Salon" style={{ maxWidth: 240 }} value={salon} onChange={(e) => setSalon(e.target.value ? Number(e.target.value) : '')}>
            <option value="">All salons</option>
            {(list.data?.salons ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
          </select>
          <label className="input-icon grow" style={{ minWidth: 200, position: 'relative' }}>
            <Search size={16} aria-hidden style={{ position: 'absolute', left: 10, top: 12 }} />
            <input className="input" style={{ paddingLeft: 32 }} aria-label="Search placements" placeholder="Student, salon or mentor" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {!admin && active.length === 0 && <Banner>No partner salons yet. Ask a salon to be a partner below; once it accepts, you can place students there.</Banner>}
        <Load q={list}>
          {(d) => d.placements.length === 0 ? (
            <Empty icon={<Handshake size={40} />} title={tab === 'CURRENT' ? 'No current placements' : 'Nothing here'}
              message={tab === 'CURRENT' ? 'Placed students show here with their salon, dates and mentor.' : undefined} />
          ) : (
            <Card>
              <div className="list">
                {d.placements.map((p) => (
                  <button key={p.id} className="list-row" style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, cursor: 'pointer', flexWrap: 'wrap' }}
                    onClick={() => navigate(`/app/placements/${p.id}`)} aria-label={`${p.studentName} at ${p.salonName}`}>
                    <div className="grow" style={{ minWidth: 200 }}>
                      <p className="bold small">{p.studentName}{admin ? <span className="muted"> · {p.schoolName}</span> : null}</p>
                      <p className="tiny muted">{[p.salonName, range(p), when(p), p.mentorName ? `Mentor: ${p.mentorName}` : p.status === 'PROPOSED' ? 'Mentor chosen when the salon accepts' : '',
                        `${hrs(p.hoursConfirmed)} confirmed`].filter(Boolean).join(' · ')}</p>
                    </div>
                    <Pill tone={TONE[p.label] ?? 'neutral'}>{p.label}</Pill>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </Load>
      </div>
      {placing && <PlaceModal partners={active} onClose={() => setPlacing(false)} />}
    </Section>
  );
}

interface StudentLite { userId: number; fullName: string; programme?: string | null }

function PlaceModal({ partners, onClose }: { partners: PartnerLink[]; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const students = useQuery({
    queryKey: ['placements', 'students'],
    queryFn: () => api.get<{ students: StudentLite[] }>('/school/students?status=ACTIVE').then((r) => r.students),
  });
  const today = new Date().toISOString().slice(0, 10);
  const [student, setStudent] = useState('');
  const [salon, setSalon] = useState(partners.length === 1 ? String(partners[0].salonId) : '');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState('');
  const [days, setDays] = useState<string[]>(['TUESDAY', 'WEDNESDAY', 'THURSDAY']);
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('17:00');
  const [note, setNote] = useState('');
  const valid = !!student && !!salon && !!start && !!end && end >= start && days.length > 0 && to > from;
  const save = useMutation({
    mutationFn: () => api.post<PlacementRow>('/placements', {
      studentId: Number(student), salonId: Number(salon), startDate: start, endDate: end, days, startTime: from, endTime: to, note: note.trim() || null,
    }),
    onSuccess: (p) => {
      toast(`Sent to ${p.salonName}. They accept and choose a mentor.`);
      qc.invalidateQueries({ queryKey: ['placements'] });
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const toggle = (d: string) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  return (
    <Modal open onClose={onClose} title="Place a student" wide actions={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Sending…' : 'Send to the salon'}</button>
    </>}>
      <div className="stack">
        <div className="grid-2">
          <Field label="Student" htmlFor="pl-student">
            <select id="pl-student" className="select" value={student} onChange={(e) => setStudent(e.target.value)}>
              <option value="" disabled>{students.isLoading ? 'Loading…' : 'Pick a student'}</option>
              {(students.data ?? []).map((s) => <option key={s.userId} value={s.userId}>{s.fullName}</option>)}
            </select>
          </Field>
          <Field label="Partner salon" htmlFor="pl-salon">
            <select id="pl-salon" className="select" value={salon} onChange={(e) => setSalon(e.target.value)}>
              <option value="" disabled>Pick a salon</option>
              {partners.map((l) => <option key={l.salonId} value={l.salonId}>{l.salonName}</option>)}
            </select>
          </Field>
          <Field label="From" htmlFor="pl-start">
            <input id="pl-start" type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="To" htmlFor="pl-end">
            <input id="pl-end" type="date" className="input" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Days">
          <div className="row" role="group" aria-label="Days" style={{ gap: 6, flexWrap: 'wrap' }}>
            {DAYS.map((d) => (
              <button key={d} type="button" className={`chip ${days.includes(d) ? 'active' : ''}`} aria-pressed={days.includes(d)} onClick={() => toggle(d)}>{SHORT[d]}</button>
            ))}
          </div>
        </Field>
        <div className="grid-2">
          <Field label="Start time" htmlFor="pl-from"><input id="pl-from" type="time" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="End time" htmlFor="pl-to"><input id="pl-to" type="time" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <Field label="Note for the salon (optional)" htmlFor="pl-note">
          <input id="pl-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Colour focus, second year" />
        </Field>
        <p className="tiny muted">The salon accepts and chooses a mentor. The student stays a member of your school only; their hours at the salon count here.</p>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ salon side (managers and mentors)

function SalonPlacements() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('CURRENT');
  const [accepting, setAccepting] = useState<PlacementRow | null>(null);
  const [declining, setDeclining] = useState<PlacementRow | null>(null);
  const list = useQuery({ queryKey: ['placements', 'salon', tab], queryFn: () => api.get<SalonList>(`/placements/salon?status=${tab}`) });
  const d = list.data;
  return (
    <Section title={d && !d.canManage ? 'Students I mentor' : 'Students on placement'} count={d?.counts[tab]}>
      <div className="stack">
        <Segmented label="Show" value={tab} onChange={setTab} options={[
          { value: 'CURRENT', label: 'Current' }, { value: 'PAST', label: 'Past' }, { value: 'ALL', label: 'All' },
        ]} />
        <Load q={list}>
          {(d) => d.placements.length === 0 ? (
            <Empty icon={<Handshake size={40} />} title="No students on placement"
              message={d.canManage ? 'When a partner school places a student with you, it shows here for you to accept.' : 'Students you mentor show here.'} />
          ) : (
            <Card>
              <div className="list">
                {d.placements.map((p) => (
                  <div key={p.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                    <button className="grow" style={{ minWidth: 200, background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', padding: 0 }}
                      onClick={() => navigate(`/app/placements/${p.id}`)} aria-label={`Open ${p.studentName}`}>
                      <p className="bold small">{p.studentName} <span className="muted">· {p.schoolName}</span></p>
                      <p className="tiny muted">{[p.programme, range(p), when(p), p.mentorName ? `Mentor: ${p.mentorName}` : '',
                        p.status === 'ACTIVE' ? `${hrs(p.hoursConfirmed)} confirmed${p.hoursWaiting > 0 ? `, ${hrs(p.hoursWaiting)} to confirm` : ''}` : ''].filter(Boolean).join(' · ')}</p>
                    </button>
                    <Pill tone={TONE[p.label] ?? 'neutral'}>{p.label}</Pill>
                    {p.canAnswer && <>
                      <button className="btn btn-primary btn-sm" onClick={() => setAccepting(p)} aria-label={`Accept ${p.studentName}`}><Check size={16} /> Accept</button>
                      <button className="btn btn-text btn-sm" onClick={() => setDeclining(p)} aria-label={`Decline ${p.studentName}`}><X size={16} /> Decline</button>
                    </>}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </Load>
      </div>
      {accepting && <MentorModal placement={accepting} accept onClose={() => setAccepting(null)} />}
      {declining && <ReasonModal title={`Decline ${declining.studentName}?`} label="Reason (optional)" confirm="Decline"
        path={`/placements/${declining.id}/decline`} done="Declined. The school was told." onClose={() => setDeclining(null)} />}
    </Section>
  );
}

function MentorModal({ placement, accept, onClose }: { placement: PlacementRow; accept?: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const choices = useQuery({
    queryKey: ['placements', placement.id, 'mentors'],
    queryFn: () => api.get<{ userId: number; fullName: string; role: string }[]>(`/placements/${placement.id}/mentors`),
  });
  const [mentor, setMentor] = useState(placement.mentorUserId ? String(placement.mentorUserId) : '');
  const save = useMutation({
    mutationFn: () => api.post<PlacementRow>(`/placements/${placement.id}/${accept ? 'accept' : 'mentor'}`, { mentorUserId: Number(mentor) }),
    onSuccess: (p) => {
      toast(accept ? `Accepted. ${p.mentorName} mentors ${p.studentName}.` : `Mentor is now ${p.mentorName}`);
      qc.invalidateQueries({ queryKey: ['placements'] });
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={accept ? `Accept ${placement.studentName}` : 'Change mentor'} actions={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" disabled={!mentor || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : accept ? 'Accept' : 'Save'}</button>
    </>}>
      <div className="stack">
        {accept && <p className="small">{placement.schoolName} · {range(placement)} · {when(placement)}{placement.note ? ` · ${placement.note}` : ''}</p>}
        <Field label="Mentor at your salon" htmlFor="pl-mentor">
          <select id="pl-mentor" className="select" value={mentor} onChange={(e) => setMentor(e.target.value)}>
            <option value="" disabled>{choices.isLoading ? 'Loading…' : 'Pick a stylist'}</option>
            {(choices.data ?? []).map((c) => <option key={c.userId} value={c.userId}>{c.fullName} ({c.role})</option>)}
          </select>
        </Field>
        <p className="tiny muted">The mentor sees this student, confirms their hours and services, and nothing else from their school.</p>
      </div>
    </Modal>
  );
}

function ReasonModal({ title, label, confirm, path, done, onClose, onDone, danger }: {
  title: string; label: string; confirm: string; path: string; done: string; onClose: () => void; onDone?: () => void; danger?: boolean;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api.post(path, { reason: reason.trim() || null }),
    onSuccess: () => { toast(done); qc.invalidateQueries({ queryKey: ['placements'] }); qc.invalidateQueries({ queryKey: ['placement'] }); onDone?.(); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={title} actions={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? 'Working…' : confirm}</button>
    </>}>
      <Field label={label} htmlFor="pl-reason">
        <input id="pl-reason" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

// ------------------------------------------------------------------ partners

function PartnersSection({ d, admin }: { d: Partners; admin: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [linking, setLinking] = useState(false);
  const [ending, setEnding] = useState<PartnerLink | null>(null);
  const answer = useMutation({
    mutationFn: ({ l, yes }: { l: PartnerLink; yes: boolean }) => api.post(`/placements/partners/${l.id}/${yes ? 'accept' : 'decline'}`),
    onSuccess: (_r, v) => { toast(v.yes ? `You're partners with ${v.l.schoolName} now` : 'Declined'); qc.invalidateQueries({ queryKey: ['placements'] }); },
    onError: (e) => toast(errorText(e), true),
  });
  const end = useMutation({
    mutationFn: (l: PartnerLink) => api.post<{ message?: string }>(`/placements/partners/${l.id}/end`),
    onSuccess: (r) => { toast(r?.message ?? 'Ended'); setEnding(null); qc.invalidateQueries({ queryKey: ['placements'] }); },
    onError: (e) => toast(errorText(e), true),
  });
  const shown = d.links.filter((l) => l.status === 'ACTIVE' || l.status === 'REQUESTED');
  const old = d.links.filter((l) => l.status === 'ENDED' || l.status === 'DECLINED');
  const other = (l: PartnerLink) => (admin ? `${l.schoolName} ↔ ${l.salonName}` : l.side === 'school' ? l.salonName : l.schoolName);
  return (
    <Section title={admin ? 'Partner links' : d.isSchool ? 'Partner salons' : 'Partner schools'} count={shown.length}
      action={admin ? <button className="btn btn-ghost btn-sm" onClick={() => setLinking(true)}><Handshake size={16} /> Link a school and a salon</button>
        : d.isSchool ? <button className="btn btn-ghost btn-sm" onClick={() => setAsking(true)}><Plus size={16} /> Ask a salon</button> : undefined}>
      {shown.length === 0 ? (
        <Empty icon={<Handshake size={40} />} title="No partners yet"
          message={d.isSchool ? 'Ask a salon to take your students on placement. Once it accepts, you can place students there.' : 'Schools that ask to place students with you show here.'} />
      ) : (
        <Card>
          <div className="list">
            {shown.map((l) => (
              <div key={l.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                <div className="grow" style={{ minWidth: 200 }}>
                  <p className="bold small">{other(l)}</p>
                  <p className="tiny muted">{[l.status === 'REQUESTED' ? `Asked by ${l.requestedByName ?? 'the school'}` : l.answeredByName ? `Accepted by ${l.answeredByName}` : '',
                    l.note, l.currentPlacements > 0 ? `${l.currentPlacements} current placement${l.currentPlacements === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</p>
                </div>
                <Pill tone={l.status === 'ACTIVE' ? 'ok' : 'warn'}>{l.status === 'REQUESTED' && l.side === 'salon' ? 'Asks to partner' : l.label}</Pill>
                {l.canAnswer && <>
                  <button className="btn btn-primary btn-sm" disabled={answer.isPending} onClick={() => answer.mutate({ l, yes: true })} aria-label={`Accept ${l.schoolName}`}><Check size={16} /> Accept</button>
                  <button className="btn btn-text btn-sm" disabled={answer.isPending} onClick={() => answer.mutate({ l, yes: false })} aria-label={`Decline ${l.schoolName}`}><X size={16} /> Decline</button>
                </>}
                {l.canEnd && !l.canAnswer && (
                  <button className="btn btn-text btn-sm" onClick={() => setEnding(l)} aria-label={`${l.status === 'REQUESTED' ? 'Take back request to' : 'End partnership with'} ${other(l)}`}>
                    {l.status === 'REQUESTED' ? 'Take back' : 'End'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
      {old.length > 0 && <p className="tiny muted" style={{ marginTop: 8 }}>Earlier: {old.map((l) => `${other(l)} (${l.label.toLowerCase()})`).join(', ')}</p>}
      {asking && <AskModal options={d.canAsk} onClose={() => setAsking(false)} />}
      {linking && <LinkModal onClose={() => setLinking(false)} />}
      <Confirm open={!!ending} danger busy={end.isPending}
        title={ending?.status === 'REQUESTED' ? 'Take back this request?' : `End the partnership with ${ending ? other(ending) : ''}?`}
        confirm={ending?.status === 'REQUESTED' ? 'Take back' : 'End partnership'}
        message={ending?.status === 'ACTIVE' ? `Current and waiting placements there end too${ending.currentPlacements ? ` (${ending.currentPlacements})` : ''}. Their hours and history stay.` : undefined}
        onConfirm={() => ending && end.mutate(ending)} onClose={() => setEnding(null)} />
    </Section>
  );
}

function AskModal({ options, onClose }: { options: Partners['canAsk']; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [salon, setSalon] = useState('');
  const [note, setNote] = useState('');
  const m = useMutation({
    mutationFn: () => api.post<PartnerLink>('/placements/partners', { salonId: Number(salon), note: note.trim() || null }),
    onSuccess: (l) => { toast(`Asked ${l.salonName}. You can place students once they accept.`); qc.invalidateQueries({ queryKey: ['placements'] }); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  const picked = options.find((o) => String(o.salonId) === salon);
  return (
    <Modal open onClose={onClose} title="Ask a salon to be a partner" actions={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" disabled={!salon || m.isPending} onClick={() => m.mutate()}>{m.isPending ? 'Sending…' : 'Send request'}</button>
    </>}>
      <div className="stack">
        {options.length === 0 ? <Banner>There are no other salons on Vela Muse to ask right now.</Banner> : (
          <Field label="Salon" htmlFor="pl-ask-salon">
            <select id="pl-ask-salon" className="select" value={salon} onChange={(e) => setSalon(e.target.value)}>
              <option value="" disabled>Pick a salon</option>
              {options.map((o) => <option key={o.salonId} value={o.salonId}>{o.name}</option>)}
            </select>
          </Field>
        )}
        {picked?.address && <p className="tiny muted"><MapPin size={12} aria-hidden /> {picked.address}</p>}
        <Field label="Message (optional)" htmlFor="pl-ask-note">
          <input id="pl-ask-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Our second-year colour students" />
        </Field>
        <p className="tiny muted">The salon's manager accepts or declines. A partnership never gives the salon your students' grades, leave or other records.</p>
      </div>
    </Modal>
  );
}

function LinkModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const salons = useSalons(true);
  const [school, setSchool] = useState('');
  const [salon, setSalon] = useState('');
  const m = useMutation({
    mutationFn: () => api.post<PartnerLink>('/placements/partners/link', { schoolId: Number(school), salonId: Number(salon) }),
    onSuccess: (l) => { toast(`${l.schoolName} and ${l.salonName} are partners now`); qc.invalidateQueries({ queryKey: ['placements'] }); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  const all = salons.data ?? [];
  return (
    <Modal open onClose={onClose} title="Link a school and a salon" actions={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className="btn btn-primary" disabled={!school || !salon || school === salon || m.isPending} onClick={() => m.mutate()}>{m.isPending ? 'Linking…' : 'Link them'}</button>
    </>}>
      <div className="stack">
        <Field label="School" htmlFor="pl-link-school">
          <select id="pl-link-school" className="select" value={school} onChange={(e) => setSchool(e.target.value)}>
            <option value="" disabled>Pick a school</option>
            {all.filter((s) => isSchoolType(s.salonType)).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Salon" htmlFor="pl-link-salon">
          <select id="pl-link-salon" className="select" value={salon} onChange={(e) => setSalon(e.target.value)}>
            <option value="" disabled>Pick a salon</option>
            {all.filter((s) => s.salonType !== 'ACADEMY' && String(s.salonId) !== school).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
          </select>
        </Field>
        <p className="tiny muted">They become partners at once, without a request. Both are told.</p>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ one placement

export function PlacementDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['placement', id];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<PlacementDetailData>(`/placements/${id}`) });
  const [mentoring, setMentoring] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [ending, setEnding] = useState(false);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const after = (d: PlacementDetailData, msg: string) => { qc.setQueryData(key, d); qc.invalidateQueries({ queryKey: ['placements'] }); toast(msg); };
  const hours = useMutation({
    mutationFn: (entryId: number) => api.post<PlacementDetailData>(`/placements/hours/${entryId}/confirm`),
    onSuccess: (d) => after(d, 'Hours confirmed'),
    onError: (e) => toast(errorText(e), true),
  });
  const service = useMutation({
    mutationFn: (logId: number) => api.post<PlacementDetailData>(`/placements/services/${logId}/confirm`),
    onSuccess: (d) => after(d, 'Service confirmed'),
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <>
      <Link to="/app/placements" className="btn btn-text btn-sm" style={{ marginBottom: 8 }}><ArrowLeft size={16} /> Placements</Link>
      <Load q={q}>
        {(d) => (
          <div className="stack-lg">
            <PageHeader eyebrow={`${d.schoolName} → ${d.salonName}`} title={d.studentName}
              sub={[d.programme, range(d), when(d)].filter(Boolean).join(' · ')}
              actions={<div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <Pill tone={TONE[d.label] ?? 'neutral'}>{d.label}</Pill>
                {d.canAnswer && <>
                  <button className="btn btn-primary btn-sm" onClick={() => setAccepting(true)}><Check size={16} /> Accept</button>
                  <button className="btn btn-text btn-sm" onClick={() => setDeclining(true)}><X size={16} /> Decline</button>
                </>}
                {d.canSetMentor && <button className="btn btn-ghost btn-sm" onClick={() => setMentoring(true)}><UserRound size={16} /> Change mentor</button>}
                {d.canEnd && <button className="btn btn-text btn-sm" onClick={() => setEnding(true)}>{d.status === 'PROPOSED' ? 'Take back' : 'End placement'}</button>}
              </div>} />
            {d.status === 'ENDED' && <Banner>Ended{d.endedByName ? ` by ${d.endedByName}` : ''}{d.endedAt ? ` on ${monthDay(d.endedAt)}` : ''}{d.endReason ? `: ${d.endReason}` : ''}. The hours and services stay on record.</Banner>}
            {d.status === 'DECLINED' && <Banner tone="warn">{d.salonName} declined{d.declineReason ? `: ${d.declineReason}` : ''}.</Banner>}
            <div className="grid-4">
              <Stat label="Mentor" value={d.mentorName ?? '—'} />
              <Stat label="Hours confirmed" value={hrs(d.hoursConfirmed)} />
              <Stat label="Hours to confirm" value={hrs(d.hoursWaiting)} />
              <Stat label="Services confirmed" value={d.servicesConfirmed} />
            </div>
            <Card>
              <p className="small"><MapPin size={14} aria-hidden /> {d.salonName}{d.salonAddress ? `, ${d.salonAddress}` : ''}</p>
              <p className="tiny muted">{[d.proposedByName && `Placed by ${d.proposedByName}`, d.answeredByName && d.status !== 'DECLINED' && `Accepted by ${d.answeredByName}`, d.note].filter(Boolean).join(' · ')}</p>
            </Card>
            <Section title="Hours at the salon" count={d.entries.length}>
              {d.entries.length === 0 ? <Empty title="No hours yet" message="The student clocks in at the salon from My hours." /> : (
                <Card>
                  <div className="list">
                    {d.entries.map((e) => (
                      <div key={e.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                        <div className="grow" style={{ minWidth: 180 }}>
                          <p className="bold small">{monthDay(e.day)} · {e.status === 'OPEN' ? 'clocked in now' : e.minutes < 60 ? `${e.minutes} min` : hrs(e.hours)}</p>
                          <p className="tiny muted">{[e.start && `${e.start}${e.end ? `–${e.end}` : ''}`, e.status === 'REJECTED' && e.rejectReason ? `Not counted: ${e.rejectReason}` : e.note,
                            e.status === 'CONFIRMED' && e.confirmedByName ? `Confirmed by ${e.confirmedByName}` : ''].filter(Boolean).join(' · ')}</p>
                        </div>
                        <Pill tone={e.status === 'CONFIRMED' ? 'ok' : e.status === 'REJECTED' ? 'danger' : e.status === 'OPEN' ? 'info' : 'warn'}>
                          {e.status === 'CONFIRMED' ? 'Confirmed' : e.status === 'REJECTED' ? 'Not counted' : e.status === 'OPEN' ? 'In progress' : 'To confirm'}
                        </Pill>
                        {e.canConfirm && <>
                          <button className="btn btn-ghost btn-sm" disabled={hours.isPending} onClick={() => hours.mutate(e.id)} aria-label={`Confirm hours on ${monthDay(e.day)}`}><Check size={16} /> Confirm</button>
                          <button className="btn btn-text btn-sm" onClick={() => setRejecting(e.id)} aria-label={`Don't count ${monthDay(e.day)}`}><X size={16} /> Don't count</button>
                        </>}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </Section>
            <Section title="Services done there" count={d.services.length}>
              {d.services.length === 0 ? <Empty title="No services yet" message="The student logs services done at the salon from My services." /> : (
                <Card>
                  <div className="list">
                    {d.services.map((s) => (
                      <div key={s.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                        <div className="grow" style={{ minWidth: 180 }}>
                          <p className="bold small">{s.quantity} × {s.service}</p>
                          <p className="tiny muted">{[monthDay(s.performedOn), s.setting === 'CLIENT' ? 'Real client' : s.setting === 'MOCK' ? 'Mock' : 'Mannequin', s.note,
                            s.status === 'CONFIRMED' && s.confirmedByName ? `Confirmed by ${s.confirmedByName}` : ''].filter(Boolean).join(' · ')}</p>
                        </div>
                        <Pill tone={s.status === 'CONFIRMED' ? 'ok' : 'warn'}>{s.status === 'CONFIRMED' ? 'Confirmed' : 'To confirm'}</Pill>
                        {s.canConfirm && <button className="btn btn-ghost btn-sm" disabled={service.isPending} onClick={() => service.mutate(s.id)}
                          aria-label={`Confirm ${s.service} on ${monthDay(s.performedOn)}`}><Check size={16} /> Confirm</button>}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </Section>
            {(accepting || mentoring) && <MentorModal placement={d} accept={accepting} onClose={() => { setAccepting(false); setMentoring(false); qc.invalidateQueries({ queryKey: key }); }} />}
            {declining && <ReasonModal title={`Decline ${d.studentName}?`} label="Reason (optional)" confirm="Decline" path={`/placements/${d.id}/decline`}
              done="Declined. The school was told." onClose={() => setDeclining(false)} />}
            {ending && <ReasonModal danger title={d.status === 'PROPOSED' ? 'Take back this placement?' : `End ${d.studentName}'s placement?`}
              label="Reason (optional)" confirm={d.status === 'PROPOSED' ? 'Take back' : 'End placement'} path={`/placements/${d.id}/end`}
              done="Placement ended. Its history stays." onClose={() => setEnding(false)} />}
            {rejecting != null && <ReasonModal danger title="Don't count these hours?" label="Why (the student is told)" confirm="Don't count"
              path={`/placements/hours/${rejecting}/reject`} done="Not counted. The student was told." onClose={() => setRejecting(null)} />}
          </div>
        )}
      </Load>
    </>
  );
}

// ------------------------------------------------------------------ the student: My placement (on My hours)

export function MyPlacements({ list, clockedIn, busy, onClockIn }: { list: PlacementRow[]; clockedIn: boolean; busy: boolean; onClockIn: (p: PlacementRow) => void }) {
  if (list.length === 0) return null;
  return (
    <Section title={list.length === 1 ? 'My placement' : 'My placements'}>
      <div className="stack">
        {list.map((p) => (
          <Card key={p.id}>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
              <Handshake size={26} aria-hidden />
              <div className="grow" style={{ minWidth: 200 }}>
                <p className="bold">{p.salonName}</p>
                {p.salonAddress && <p className="tiny muted"><MapPin size={12} aria-hidden /> {p.salonAddress}</p>}
                <p className="tiny muted">{[range(p), when(p), p.mentorName ? `Mentor: ${p.mentorName}` : ''].filter(Boolean).join(' · ')}</p>
                <p className="tiny muted">Your hours there count toward your school total, marked “at {p.salonName}”. {p.salonName} confirms them.
                  {p.hoursConfirmed > 0 ? ` ${hrs(p.hoursConfirmed)} confirmed so far.` : ''}</p>
              </div>
              <Pill tone={TONE[p.label] ?? 'neutral'}>{p.label}</Pill>
              {!clockedIn && (
                <button className="btn btn-primary" disabled={busy || !p.canClockIn} onClick={() => onClockIn(p)}
                  title={p.canClockIn ? undefined : p.today ? undefined : `Your placement is on ${p.dayLabels}`}>
                  <LogIn size={18} /> Clock in at {p.salonName}
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </Section>
  );
}

/** For My services: where a student may log a service done at a salon. */
export function usePlacementChoices(enabled: boolean) {
  const q = useQuery({
    queryKey: ['school', 'me'],
    queryFn: () => api.get<{ placements?: PlacementRow[] }>('/school/me'),
    enabled,
  });
  return q.data?.placements ?? [];
}
