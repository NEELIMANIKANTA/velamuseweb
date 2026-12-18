// School records: attendance and hours (students clock in and out or tap "I'm here"; an instructor confirms),
// hours left and the projected graduation date, the learning roadmap, practice suggestions from the service
// counts, the Excel / CSV export, and the director's school rules.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  ArrowDown, ArrowLeft, ArrowUp, Check, Clock, Download, Flag, LogIn, LogOut, Pencil, Plus, Settings2, Sparkles, Trash2, Users, X,
} from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { downloadFile } from '@/lib/download';
import { useAuth } from '@/lib/auth';
import { useSchoolChoice } from '../manager/shared';
import { Avatar, Banner, Card, Chips, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Stat, useToast, type Tone } from '@/components/ui';
import { monthDay } from './shared';
import { EnrolmentCard, type Enrolment } from './students';
import { Toggle } from './addStudents';
import { MyPlacements, type PlacementRow } from './placements';

// ------------------------------------------------------------------ types

type Source = 'CLOCK' | 'SCHEDULE' | 'MISSED' | 'STAFF';
type Status = 'OPEN' | 'PENDING' | 'CONFIRMED' | 'REJECTED';

export interface AttEntry {
  id: number;
  studentUserId: number;
  studentName: string | null;
  day: string;
  start: string | null;
  end: string | null;
  minutes: number;
  hours: number;
  source: Source;
  status: Status;
  note: string | null;
  autoClosed: boolean;
  addedByName: string | null;
  confirmedByName: string | null;
  rejectReason: string | null;
  canDelete: boolean;
  placementId?: number | null;
  /** Hours at a partner salon on placement. */
  placeName?: string | null;
}

export interface Hours {
  requiredHours: number;
  confirmedHours: number;
  transferHours: number;
  doneHours: number;
  pendingHours: number;
  remainingHours: number;
  percent: number;
  weeklyHours: number;
  weeklyBasis: 'PLAN' | 'RECENT';
  projectedGraduation: string | null;
  plannedGraduation: string | null;
  plannedWeeklyHours: number;
  behindPlan: boolean;
  finished: boolean;
  daysLast30: number;
}

interface Stage { id: number; name: string; description: string | null; hoursTarget: number | null; state?: 'DONE' | 'CURRENT' | 'NEXT' }

export interface Roadmap {
  stages: Stage[];
  currentStageId: number | null;
  currentStage: string | null;
  stageSince: string | null;
  stageSetByName: string | null;
  readyForNext: string | null;
}

interface Suggestion { service: string; done: number; goal: number | null; message: string; suggestion: string; perWeek: number }

interface Settings {
  requiredHours: number;
  countBy: 'CLOCK' | 'SCHEDULE';
  maxHoursPerDay: number;
  weeklyTargetHours: number;
  backfillDays: number;
  schedule: Record<string, number>;
  programmeWord: string;
  finishWord: string;
  ownStudentsOnly: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface StudentPage {
  student: { userId: number; fullName: string; email: string };
  today: string;
  settings: Settings;
  scheduledToday: number;
  open: AttEntry | null;
  todayHours: number;
  canClockIn: boolean;
  canCheckIn: boolean;
  canAddHours: boolean;
  hours: Hours;
  enrolment: Enrolment;
  roadmap: Roadmap;
  suggestions: Suggestion[];
  entries: AttEntry[];
  progress: { startDate: string | null; transferHours: number; stageId: number | null };
  canConfirm?: boolean;
  message?: string;
  placements?: PlacementRow[];
}

interface OverviewRow {
  userId: number;
  fullName: string;
  classes: string[];
  hours: Hours;
  stage: string | null;
  pending: number;
  lastDay: string | null;
  topGap: string | null;
}

interface Overview {
  today: string;
  settings: Settings;
  classes: { id: number; name: string }[];
  stages: Stage[];
  students: OverviewRow[];
  pendingCount: number;
  canConfirm: boolean;
  canSettings: boolean;
}

const SOURCE_LABEL: Record<Source, string> = { CLOCK: 'Clock-in', SCHEDULE: 'Class day', MISSED: 'Missed day', STAFF: 'Added by staff' };
const STATUS_INFO: Record<Status, { label: string; tone: Tone }> = {
  OPEN: { label: 'Clocked in', tone: 'info' },
  PENDING: { label: 'Waiting', tone: 'warn' },
  CONFIRMED: { label: 'Confirmed', tone: 'ok' },
  REJECTED: { label: 'Not counted', tone: 'danger' },
};
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DAY_LABEL: Record<string, string> = { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' };

const hrs = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} h`;
/** An entry's length: minutes under an hour, so a short clock-in doesn't read as 0 h. */
const len = (e: AttEntry) => (e.minutes < 60 ? `${e.minutes} min` : hrs(e.hours));
const longDate = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '–');

function entryTimes(e: AttEntry) {
  if (e.start && e.end) return `${e.start}–${e.end}`;
  if (e.start) return `In at ${e.start}`;
  return SOURCE_LABEL[e.source];
}

function HoursBar({ h }: { h: Hours }) {
  return (
    <div className="track-goal" title={`${h.percent}% of ${h.requiredHours} hours`}>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={h.percent} aria-label="Hours done">
        <span style={{ width: `${h.percent}%` }} />
      </div>
      <span className="tiny bold num">{h.percent}%</span>
    </div>
  );
}

// ------------------------------------------------------------------ shared pieces

export function HoursStats({ h }: { h: Hours }) {
  return (
    <div className="stack">
      <div className="grid-4">
        <Stat label="Hours done" value={hrs(h.doneHours)} hint={h.transferHours > 0 ? `incl. ${hrs(h.transferHours)} transferred` : `of ${h.requiredHours} required`} />
        <Stat label="Hours left" value={hrs(h.remainingHours)} hint={h.finished ? 'All hours done' : `${h.percent}% done`} />
        <Stat label="Waiting" value={hrs(h.pendingHours)} hint="for an instructor to confirm" />
        <Stat label={h.finished ? 'Hours complete' : 'Projected graduation'} value={h.finished ? 'Done' : longDate(h.projectedGraduation)}
          hint={h.finished ? undefined : h.weeklyBasis === 'PLAN' ? `at the planned ${h.weeklyHours} h a week` : `at your pace of ${h.weeklyHours} h a week`} />
      </div>
      <HoursBar h={h} />
      {h.behindPlan && h.plannedGraduation && (
        <p className="small sch-note">
          <Flag size={15} aria-hidden /> At the school's planned {h.plannedWeeklyHours} hours a week, graduation would be {longDate(h.plannedGraduation)}.
        </p>
      )}
    </div>
  );
}

export function RoadmapView({ r, onMove, busy }: { r: Roadmap; onMove?: (stageId: number) => void; busy?: boolean }) {
  return (
    <div className="stack">
      <ol className="sch-roadmap" aria-label="Learning roadmap">
        {r.stages.map((s, i) => (
          <li key={s.id} className={`sch-stage ${(s.state ?? '').toLowerCase()}`} aria-current={s.state === 'CURRENT' ? 'step' : undefined}>
            <span className="sch-dot" aria-hidden>{s.state === 'DONE' ? <Check size={14} /> : i + 1}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <p className="bold small">
                {s.name} {s.state === 'CURRENT' && <Pill tone="info">Now</Pill>}
              </p>
              {s.description && <p className="tiny muted">{s.description}</p>}
              {s.hoursTarget != null && s.hoursTarget > 0 && <p className="tiny muted">Usually from {s.hoursTarget} hours</p>}
            </div>
            {onMove && s.state !== 'CURRENT' && (
              <button className="btn btn-text btn-sm" disabled={busy} onClick={() => onMove(s.id)} aria-label={`Move to ${s.name}`}>
                Move here
              </button>
            )}
          </li>
        ))}
      </ol>
      {(r.stageSince || r.readyForNext) && (
        <p className="tiny muted">
          {r.stageSince && `On ${r.currentStage} since ${monthDay(r.stageSince)}${r.stageSetByName ? `, moved by ${r.stageSetByName}` : ''}. `}
          {r.readyForNext && `Hours are enough for ${r.readyForNext}.`}
        </p>
      )}
    </div>
  );
}

function Suggestions({ list, staff }: { list: Suggestion[]; staff?: boolean }) {
  if (list.length === 0) {
    return <p className="small muted">{staff ? 'No gaps: services are balanced against the goals.' : 'Nice balance. Keep practising across all services.'}</p>;
  }
  return (
    <div className="list">
      {list.map((s) => (
        <div key={s.service} className="list-row">
          <Sparkles size={18} aria-hidden className="muted" />
          <div className="grow" style={{ minWidth: 0 }}>
            <p className="bold small">{s.message}</p>
            <p className="tiny muted">{s.suggestion}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function EntryModal({
  open, onClose, title, studentId, entry, onSaved, backfillDays, today,
}: {
  open: boolean; onClose: () => void; title: string; studentId?: number; entry?: AttEntry | null;
  onSaved: () => void; backfillDays?: number; today: string;
}) {
  const toast = useToast();
  const [day, setDay] = useState(today);
  const [mode, setMode] = useState<'times' | 'hours'>('times');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('15:00');
  const [hours, setHours] = useState('6');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!open) return;
    setDay(entry?.day ?? today);
    setMode(entry && !entry.start ? 'hours' : 'times');
    setStart(entry?.start ?? '09:00');
    setEnd(entry?.end ?? '15:00');
    setHours(entry ? String(entry.hours) : '6');
    setNote(entry?.note ?? '');
  }, [open, entry, today]);
  const minDay = backfillDays != null ? new Date(new Date(`${today}T12:00:00`).getTime() - backfillDays * 86400000).toISOString().slice(0, 10) : undefined;
  const save = useMutation({
    mutationFn: () => {
      const body = { studentId, day, note: note.trim() || null, ...(mode === 'times' ? { start, end } : { hours: Number(hours) }) };
      return entry ? api.put(`/school/attendance/${entry.id}`, body) : api.post('/school/attendance', body);
    },
    onSuccess: () => { toast(entry ? 'Hours corrected' : studentId ? 'Hours added' : 'Sent to your instructor'); onSaved(); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  const student = !studentId && !entry;
  return (
    <Modal open={open} onClose={onClose} title={title}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending || (student && !note.trim())} onClick={() => save.mutate()}>
          {entry ? 'Save' : student ? 'Send' : 'Add hours'}
        </button>
      </>}>
      <div className="stack">
        <Field label="Day" htmlFor="att-day" hint={student && backfillDays != null ? `Up to ${backfillDays} days back. Older days: ask your instructor.` : undefined}>
          <input id="att-day" className="input" type="date" value={day} max={today} min={student ? minDay : undefined} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Chips label="How" value={mode} onChange={setMode} options={[{ value: 'times', label: 'Start and end' }, { value: 'hours', label: 'Hours only' }]} />
        {mode === 'times' ? (
          <div className="row" style={{ gap: 12 }}>
            <Field label="Start" htmlFor="att-start"><input id="att-start" className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <Field label="End" htmlFor="att-end"><input id="att-end" className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          </div>
        ) : (
          <Field label="Hours" htmlFor="att-hours">
            <input id="att-hours" className="input" type="number" min={0.25} max={16} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} />
          </Field>
        )}
        <Field label={student ? 'Why it was missed' : 'Note'} htmlFor="att-note" hint={student ? 'For example: forgot to clock in, phone died.' : 'Optional, for example: paper sign-in sheet.'}>
          <input id="att-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ student: My hours

export function MyHours() {
  const qc = useQueryClient();
  const toast = useToast();
  const key: QueryKey = ['school', 'me'];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StudentPage>('/school/me') });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AttEntry | null>(null);
  const act = useMutation({
    mutationFn: (what: 'clock-in' | 'clock-out' | 'check-in' | PlacementRow) => typeof what === 'string'
      ? api.post<StudentPage>(`/school/me/${what}`) : api.post<StudentPage>(`/school/me/clock-in?placementId=${what.id}`),
    onSuccess: (d, what) => {
      qc.setQueryData(key, d);
      toast(typeof what !== 'string' ? `Clocked in at ${what.salonName}` : what === 'clock-in' ? 'Clocked in' : what === 'check-in' ? 'Marked here. Your instructor confirms the hours.' : d.message ?? 'Clocked out');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const remove = useMutation({
    mutationFn: (e: AttEntry) => api.del(`/school/attendance/${e.id}`),
    onSuccess: () => { setRemoving(null); toast('Removed'); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <>
      <PageHeader eyebrow="Vela Academy" title="My hours"
        sub="Your school hours, hours left, when you're on track to graduate, and where you are on your learning roadmap." />
      <Load q={q}>
        {(d) => (
          <div className="stack-lg">
            {d.enrolment.status !== 'ACTIVE' && (
              <Banner tone="warn">
                {d.enrolment.status === 'ON_HOLD'
                  ? `Your place at the school is on hold${d.enrolment.statusReason ? ` (${d.enrolment.statusReason})` : ''}. You can see your hours, but can't add new ones until your school makes you active again.`
                  : `You're ${d.enrolment.label.toLowerCase()}. Your hours and records stay here.`}
              </Banner>
            )}
            <Card className="sch-clock">
              <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
                <Clock size={26} aria-hidden />
                <div className="grow" style={{ minWidth: 0 }}>
                  {d.settings.countBy === 'CLOCK' ? (
                    <>
                      <p className="bold">{d.open ? `Clocked in${d.open.placeName ? ` at ${d.open.placeName}` : ''} since ${d.open.start}` : 'Not clocked in'}</p>
                      <p className="tiny muted">Today: {hrs(d.todayHours)} recorded · limit {d.settings.maxHoursPerDay} h a day</p>
                    </>
                  ) : (
                    <>
                      <p className="bold">{d.scheduledToday > 0 ? `Class today: ${d.scheduledToday} hours` : 'No class on the schedule today'}</p>
                      <p className="tiny muted">Your school counts the hours on the class schedule. Tap I'm here when you arrive.</p>
                    </>
                  )}
                </div>
                {d.settings.countBy === 'CLOCK' ? (
                  d.open ? (
                    <button className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate('clock-out')}><LogOut size={18} /> Clock out</button>
                  ) : (
                    <button className="btn btn-primary" disabled={act.isPending || !d.canClockIn} onClick={() => act.mutate('clock-in')}><LogIn size={18} /> Clock in</button>
                  )
                ) : (
                  <button className="btn btn-primary" disabled={act.isPending || !d.canCheckIn} onClick={() => act.mutate('check-in')}><Check size={18} /> I'm here</button>
                )}
              </div>
            </Card>
            <MyPlacements list={d.placements ?? []} clockedIn={!!d.open} busy={act.isPending} onClockIn={(p) => act.mutate(p)} />
            <Section title="Hours">
              <HoursStats h={d.hours} />
            </Section>
            <Section title="Learning roadmap">
              <Card><RoadmapView r={d.roadmap} /></Card>
            </Section>
            <Section title="What to practise next">
              <Card><Suggestions list={d.suggestions} /></Card>
            </Section>
            <Section title="Attendance" count={d.entries.length}
              action={d.canAddHours ? <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}><Plus size={16} /> Add a missed day</button> : undefined}>
              <EntryList entries={d.entries} onRemove={setRemoving} />
            </Section>
            <EntryModal open={adding} onClose={() => setAdding(false)} title="Add a missed day" today={d.today} backfillDays={d.settings.backfillDays}
              onSaved={() => qc.invalidateQueries({ queryKey: key })} />
            <Confirm open={!!removing} title="Remove this entry?" danger confirm="Remove" busy={remove.isPending}
              message={removing ? `${monthDay(removing.day)}: ${len(removing)}. It hasn't been confirmed yet.` : undefined}
              onConfirm={() => removing && remove.mutate(removing)} onClose={() => setRemoving(null)} />
          </div>
        )}
      </Load>
    </>
  );
}

function EntryList({
  entries, onRemove, staff, onConfirm, onReject, onEdit, busy,
}: {
  entries: AttEntry[]; onRemove?: (e: AttEntry) => void; staff?: boolean; busy?: boolean;
  onConfirm?: (e: AttEntry) => void; onReject?: (e: AttEntry) => void; onEdit?: (e: AttEntry) => void;
}) {
  if (entries.length === 0) {
    return <Empty icon={<Clock size={40} />} title="No hours yet" message={staff ? 'Clock-ins and class days appear here.' : 'Clock in when you arrive; your hours appear here.'} />;
  }
  return (
    <Card>
      <div className="list">
        {entries.map((e) => (
          <div key={e.id} className="list-row" style={{ flexWrap: 'wrap' }}>
            <div className="grow" style={{ minWidth: 180 }}>
              <p className="bold small">{monthDay(e.day)} · {e.status === 'OPEN' ? 'in progress' : len(e)}</p>
              <p className="tiny muted">
                {[e.placeName ? `at ${e.placeName}` : '', entryTimes(e), e.start && (e.source === 'MISSED' || e.source === 'STAFF') ? SOURCE_LABEL[e.source] : '', e.autoClosed ? 'clocked out automatically' : '',
                  e.status === 'REJECTED' && e.rejectReason ? `Not counted: ${e.rejectReason}` : e.note ?? '',
                  e.confirmedByName && e.status === 'CONFIRMED' ? `Confirmed by ${e.confirmedByName}` : ''].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Pill tone={STATUS_INFO[e.status].tone}>{STATUS_INFO[e.status].label}</Pill>
            {staff && e.status === 'PENDING' && onConfirm && !e.placeName && (
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onConfirm(e)} aria-label={`Confirm ${monthDay(e.day)}`}><Check size={16} /> Confirm</button>
            )}
            {staff && (e.status === 'CONFIRMED' || (e.status === 'PENDING' && !e.placeName)) && onReject && (
              <button className="btn btn-text btn-sm" disabled={busy} onClick={() => onReject(e)} aria-label={`Don't count ${monthDay(e.day)}`}><X size={16} /> Don't count</button>
            )}
            {staff && e.status !== 'OPEN' && onEdit && (
              <button className="icon-btn" onClick={() => onEdit(e)} aria-label={`Correct ${monthDay(e.day)}`} title="Correct"><Pencil size={16} /></button>
            )}
            {!staff && e.canDelete && onRemove && (
              <button className="icon-btn" onClick={() => onRemove(e)} aria-label={`Remove ${monthDay(e.day)}`} title="Remove"><Trash2 size={16} /></button>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

function RejectModal({ entry, onClose, onDone }: { entry: AttEntry | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [entry]);
  const m = useMutation({
    mutationFn: () => api.post(`/school/attendance/${entry!.id}/reject`, { reason }),
    onSuccess: () => { toast('Not counted. The student was told why.'); onDone(); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open={!!entry} onClose={onClose} title="Don't count these hours?"
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" disabled={!reason.trim() || m.isPending} onClick={() => m.mutate()}>Don't count</button>
      </>}>
      <div className="stack">
        {entry && <p className="small">{entry.studentName} · {monthDay(entry.day)} · {len(entry)}</p>}
        <Field label="Reason" htmlFor="att-reason" hint="The student sees this.">
          <input id="att-reason" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ staff: overview

async function download(kind: string, q: string) {
  return downloadFile(`/school/export/${kind}${q}`, `vela-${kind}.csv`);
}

function ExportModal({ open, onClose, classId, today, salonId }: { open: boolean; onClose: () => void; classId: string; today: string; salonId?: number | null }) {
  const toast = useToast();
  const [kind, setKind] = useState<'students' | 'attendance' | 'services'>('students');
  const monthAgo = new Date(new Date(`${today}T12:00:00`).getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const p = new URLSearchParams();
      if (classId !== 'all') p.set('classId', classId);
      if (salonId != null) p.set('salonId', String(salonId));
      if (kind !== 'students') { p.set('from', from); p.set('to', to); }
      await download(kind, p.toString() ? `?${p}` : '');
      toast('Downloaded. Open it in Excel or Google Sheets.');
      onClose();
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Export to Excel (CSV)"
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={go}><Download size={16} /> Download</button>
      </>}>
      <div className="stack">
        <Chips label="What to export" value={kind} onChange={setKind}
          options={[{ value: 'students', label: 'Students' }, { value: 'attendance', label: 'Attendance' }, { value: 'services', label: 'Services' }]} />
        <p className="small muted">
          {kind === 'students' ? 'One row per student: hours, hours left, projected graduation, roadmap stage, service totals and the biggest gap.'
            : kind === 'attendance' ? 'Every clock-in, class day and missed day, with who confirmed it.'
              : 'Every service students recorded, with where (mannequin, mock or client) and who confirmed it.'}
          {classId !== 'all' && ' Only the class you picked.'}
        </p>
        {kind !== 'students' && (
          <div className="row" style={{ gap: 12 }}>
            <Field label="From" htmlFor="exp-from"><input id="exp-from" className="input" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To" htmlFor="exp-to"><input id="exp-to" className="input" type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** "?salonId=3" for the admin's chosen school, "" for everyone else. */
const schoolParam = (admin: boolean, salonId: number | null | undefined, more?: URLSearchParams) => {
  const p = new URLSearchParams(more);
  if (admin && salonId != null) p.set('salonId', String(salonId));
  const t = p.toString();
  return t ? `?${t}` : '';
};

export function StaffAttendance() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { admin, salonId, picker } = useSchoolChoice(user);
  const pick = admin ? salonId : undefined;
  const [cls, setCls] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [rejecting, setRejecting] = useState<AttEntry | null>(null);
  useEffect(() => { setCls('all'); }, [salonId]);
  const q = useQuery({
    queryKey: ['school', 'overview', salonId ?? 'mine', cls],
    queryFn: () => api.get<Overview>(`/school/overview${schoolParam(admin, salonId, cls === 'all' ? undefined : new URLSearchParams({ classId: cls }))}`),
    enabled: !admin || salonId != null,
  });
  const canConfirm = !!q.data?.canConfirm;
  const pending = useQuery({
    queryKey: ['school', 'pending', salonId ?? 'mine'],
    queryFn: () => api.get<AttEntry[]>(`/school/attendance/pending${schoolParam(admin, salonId)}`),
    enabled: canConfirm,
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['school'] }); };
  const confirm = useMutation({
    mutationFn: (ids: number[]) => api.post<{ confirmed: number }>('/school/attendance/confirm', { ids }),
    onSuccess: (r) => { toast(r.confirmed === 1 ? 'Confirmed' : `${r.confirmed} confirmed`); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const waiting = (pending.data ?? []).filter((e) => e.status === 'PENDING');
  const inNow = (pending.data ?? []).filter((e) => e.status === 'OPEN');
  return (
    <>
      <PageHeader eyebrow="Academy" title="Attendance & hours"
        sub="Confirm hours, see each student's hours left and projected graduation, their roadmap stage and what they should practise."
        actions={<div className="row" style={{ gap: 8 }}>
          {picker}
          {q.data?.canSettings && <Link to="/app/attendance/rules" className="btn btn-ghost btn-sm"><Settings2 size={16} /> School rules</Link>}
          <button className="btn btn-ghost btn-sm" onClick={() => setExporting(true)} disabled={!q.data}><Download size={16} /> Export</button>
        </div>} />
      <div className="stack-lg">
        {canConfirm && (
          <Section title="Waiting for you" count={waiting.length}
            action={waiting.length > 1 ? (
              <button className="btn btn-primary btn-sm" disabled={confirm.isPending} onClick={() => confirm.mutate(waiting.map((e) => e.id))}>
                <Check size={16} /> Confirm all {waiting.length}
              </button>
            ) : undefined}>
            {waiting.length === 0 ? (
              <p className="small muted">Nothing to confirm. {inNow.length > 0 && `${inNow.length} clocked in now: ${inNow.map((e) => e.studentName).join(', ')}.`}</p>
            ) : (
              <>
                {inNow.length > 0 && <p className="tiny muted">Clocked in now: {inNow.map((e) => `${e.studentName} (since ${e.start})`).join(', ')}</p>}
                <Card>
                  <div className="list">
                    {waiting.map((e) => (
                      <div key={e.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                        <Avatar name={e.studentName ?? '?'} size={32} />
                        <div className="grow" style={{ minWidth: 180 }}>
                          <p className="bold small">{e.studentName} · {monthDay(e.day)} · {len(e)}</p>
                          <p className="tiny muted">{[entryTimes(e), e.start ? SOURCE_LABEL[e.source] : '', e.autoClosed ? 'clocked out automatically' : '', e.note ?? ''].filter(Boolean).join(' · ')}</p>
                        </div>
                        <button className="btn btn-ghost btn-sm" disabled={confirm.isPending} onClick={() => confirm.mutate([e.id])}
                          aria-label={`Confirm ${e.studentName} ${monthDay(e.day)}`}><Check size={16} /> Confirm</button>
                        <button className="btn btn-text btn-sm" onClick={() => setRejecting(e)} aria-label={`Don't count ${e.studentName} ${monthDay(e.day)}`}>
                          <X size={16} /> Don't count
                        </button>
                      </div>
                    ))}
                  </div>
                </Card>
              </>
            )}
          </Section>
        )}
        {q.data && q.data.classes.length > 0 && (
          <Chips label="Class" value={cls} onChange={setCls}
            options={[{ value: 'all', label: 'All students' }, ...q.data.classes.map((c) => ({ value: String(c.id), label: c.name }))]} />
        )}
        <Load q={q}>
          {(o) => (
            <Section title="Students" count={o.students.length}>
              <p className="tiny muted" style={{ marginBottom: 8 }}>
                {o.settings.requiredHours} hours required · hours count by {o.settings.countBy === 'CLOCK' ? 'clock-in' : 'class schedule'} · planned {o.settings.weeklyTargetHours} h a week
              </p>
              {o.students.length === 0 ? (
                <Empty icon={<Users size={40} />} title="No students yet" message="Students of your school appear here with their hours." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Hours</th>
                        <th className="num">Left</th>
                        <th>Projected graduation</th>
                        <th>Stage</th>
                        <th className="num">Waiting</th>
                        <th>Practise next</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.students.map((s) => (
                        <tr key={s.userId} className="clickable" onClick={() => navigate(`/app/attendance/${s.userId}`)}>
                          <td>
                            <Link to={`/app/attendance/${s.userId}`} className="row" style={{ gap: 10, color: 'inherit' }} onClick={(e) => e.stopPropagation()}>
                              <Avatar name={s.fullName} size={32} />
                              <span style={{ minWidth: 0 }}>
                                <span className="bold small" style={{ display: 'block' }}>{s.fullName}</span>
                                <span className="tiny muted">{s.lastDay ? `Last in ${monthDay(s.lastDay)}` : 'No hours yet'}{s.classes.length ? ` · ${s.classes.join(', ')}` : ''}</span>
                              </span>
                            </Link>
                          </td>
                          <td style={{ minWidth: 150 }}>
                            <span className="tiny bold num" style={{ whiteSpace: 'nowrap' }}>{hrs(s.hours.doneHours)}</span>
                            <HoursBar h={s.hours} />
                          </td>
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>{hrs(s.hours.remainingHours)}</td>
                          <td className="small">
                            {s.hours.finished ? <Pill tone="ok">Hours done</Pill> : longDate(s.hours.projectedGraduation)}
                            {s.hours.behindPlan && <span className="tiny muted" style={{ display: 'block' }}>behind plan ({s.hours.weeklyHours} h a week)</span>}
                          </td>
                          <td className="small">{s.stage ?? '–'}</td>
                          <td className="num">{s.pending > 0 ? <Pill tone="warn">{s.pending}</Pill> : 0}</td>
                          <td className="tiny" style={{ maxWidth: 240 }}>{s.topGap ?? <span className="muted">Balanced</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          )}
        </Load>
      </div>
      <RejectModal entry={rejecting} onClose={() => setRejecting(null)} onDone={refresh} />
      {q.data && <ExportModal open={exporting} onClose={() => setExporting(false)} classId={cls} today={q.data.today} salonId={pick} />}
    </>
  );
}

// ------------------------------------------------------------------ staff: one student

export function StudentAttendance() {
  const { studentId } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const key: QueryKey = ['school', 'student', studentId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StudentPage>(`/school/students/${studentId}`) });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AttEntry | null>(null);
  const [rejecting, setRejecting] = useState<AttEntry | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['school'] });
  const confirm = useMutation({
    mutationFn: (e: AttEntry) => api.post(`/school/attendance/${e.id}/confirm`),
    onSuccess: () => { toast('Confirmed'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const move = useMutation({
    mutationFn: (stageId: number) => api.put<StudentPage>(`/school/students/${studentId}/progress`, { stageId }),
    onSuccess: (d) => { qc.setQueryData(key, d); toast(`Moved to ${d.roadmap.currentStage}. The student was told.`); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Load q={q}>
      {(d) => (
        <>
          <Link to="/app/attendance" className="btn btn-text btn-sm" style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> Attendance & hours</Link>
          <PageHeader eyebrow="Student" title={d.student.fullName}
            sub={[d.student.email, d.enrolment.programme ?? '', d.progress.startDate ? `Started ${longDate(d.progress.startDate)}` : ''].filter(Boolean).join(' · ')}
            actions={d.canConfirm ? <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setProgressOpen(true)}><Pencil size={16} /> {d.enrolment.programmeWord}, start & transfer hours</button>
              <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}><Plus size={16} /> Add hours</button>
            </div> : undefined} />
          <div className="stack-lg">
            <EnrolmentCard userId={d.student.userId} />
            <Section title="Hours"><HoursStats h={d.hours} /></Section>
            <Section title="Learning roadmap">
              <Card><RoadmapView r={d.roadmap} onMove={d.canConfirm ? (id) => move.mutate(id) : undefined} busy={move.isPending} /></Card>
            </Section>
            <Section title="Gap suggestions">
              <Card><Suggestions list={d.suggestions} staff /></Card>
              <p className="tiny muted" style={{ marginTop: 6 }}>From the confirmed service counts. <Link to={`/app/tracker/${d.student.userId}`}>Open services</Link></p>
            </Section>
            <Section title="Attendance" count={d.entries.length}>
              <EntryList entries={d.entries} staff busy={confirm.isPending}
                onConfirm={d.canConfirm ? (e) => confirm.mutate(e) : undefined}
                onReject={d.canConfirm ? setRejecting : undefined}
                onEdit={d.canConfirm ? setEditing : undefined} />
            </Section>
          </div>
          <EntryModal open={adding} onClose={() => setAdding(false)} title={`Add hours for ${d.student.fullName}`} studentId={d.student.userId}
            today={d.today} onSaved={refresh} />
          <EntryModal open={!!editing} onClose={() => setEditing(null)} title="Correct hours" entry={editing} today={d.today} onSaved={refresh} />
          <RejectModal entry={rejecting} onClose={() => setRejecting(null)} onDone={refresh} />
          <ProgressModal open={progressOpen} onClose={() => setProgressOpen(false)} data={d} onSaved={(n) => { qc.setQueryData(key, n); refresh(); }} />
        </>
      )}
    </Load>
  );
}

function ProgressModal({ open, onClose, data, onSaved }: { open: boolean; onClose: () => void; data: StudentPage; onSaved: (d: StudentPage) => void }) {
  const toast = useToast();
  const [start, setStart] = useState('');
  const [transfer, setTransfer] = useState('0');
  const [programme, setProgramme] = useState('');
  useEffect(() => {
    if (!open) return;
    setProgramme(data.enrolment.programme ?? '');
    setStart(data.progress.startDate ?? '');
    setTransfer(String(data.progress.transferHours ?? 0));
  }, [open, data]);
  const m = useMutation({
    mutationFn: () => api.put<StudentPage>(`/school/students/${data.student.userId}/progress`, { startDate: start || null, transferHours: Number(transfer) || 0, programme: programme.trim() }),
    onSuccess: (d) => { toast('Saved'); onSaved(d); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open={open} onClose={onClose} title={`${data.enrolment.programmeWord}, start date & transfer hours`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={m.isPending} onClick={() => m.mutate()}>Save</button>
      </>}>
      <div className="stack">
        <Field label={data.enrolment.programmeWord} htmlFor="pr-programme" hint="Optional, e.g. Cosmetology, Barbering or Nails.">
          <input id="pr-programme" className="input" maxLength={80} value={programme} onChange={(e) => setProgramme(e.target.value)} />
        </Field>
        <Field label="Start date" htmlFor="pr-start" hint="The day the student started at your school.">
          <input id="pr-start" className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Transfer hours" htmlFor="pr-transfer" hint="Hours from another school or from before you used Vela. They count toward the required hours.">
          <input id="pr-transfer" className="input" type="number" min={0} max={data.hours.requiredHours} step={0.5} value={transfer} onChange={(e) => setTransfer(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ director: school rules and roadmap

interface SettingsPage { settings: Settings; stages: Stage[]; canChange: boolean }

export function SchoolRules() {
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const { admin, salonId, picker } = useSchoolChoice(user);
  const sp = schoolParam(admin, salonId);
  const key = ['school', 'settings', salonId ?? 'mine'];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<SettingsPage>(`/school/settings${sp}`), enabled: !admin || salonId != null });
  const [s, setS] = useState<Settings | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  useEffect(() => {
    if (q.data) { setS(q.data.settings); setStages(q.data.stages); }
  }, [q.data]);
  const saveRules = useMutation({
    mutationFn: () => api.put<SettingsPage>(`/school/settings${sp}`, s),
    onSuccess: (d) => { qc.setQueryData(key, d); qc.invalidateQueries({ queryKey: ['school'] }); toast('School rules saved'); },
    onError: (e) => toast(errorText(e), true),
  });
  const saveRoadmap = useMutation({
    mutationFn: () => api.put<SettingsPage>(`/school/roadmap${sp}`, { stages: stages.map((x) => ({ id: x.id > 0 ? x.id : null, name: x.name, description: x.description, hoursTarget: x.hoursTarget })) }),
    onSuccess: (d) => { qc.setQueryData(key, d); qc.invalidateQueries({ queryKey: ['school'] }); toast('Roadmap saved'); },
    onError: (e) => toast(errorText(e), true),
  });
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const setStage = (i: number, patch: Partial<Stage>) => setStages((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const moveStage = (i: number, d: -1 | 1) => setStages((l) => {
    const n = [...l];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    return n;
  });
  return (
    <>
      <Link to="/app/attendance" className="btn btn-text btn-sm" style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> Attendance & hours</Link>
      <PageHeader eyebrow="School" title="School rules"
        sub="Required hours differ by state. Set yours, how hours count, the daily limit, and the stages of your learning roadmap."
        actions={picker} />
      <Load q={q}>
        {(d) => !s ? null : (
          <div className="stack-lg">
            <Section title="Hours and attendance">
              <Card>
                <div className="stack">
                  <div className="grid-4">
                    <Field label="Required hours" htmlFor="sr-req" hint="To graduate (state rule)">
                      <input id="sr-req" className="input" type="number" min={100} max={3000} value={s.requiredHours} disabled={!d.canChange}
                        onChange={(e) => setS({ ...s, requiredHours: num(e.target.value) })} />
                    </Field>
                    <Field label="Daily limit (hours)" htmlFor="sr-max" hint="Most hours counted in a day">
                      <input id="sr-max" className="input" type="number" min={1} max={16} value={s.maxHoursPerDay} disabled={!d.canChange}
                        onChange={(e) => setS({ ...s, maxHoursPerDay: num(e.target.value) })} />
                    </Field>
                    <Field label="Planned hours a week" htmlFor="sr-week" hint="For the graduation date">
                      <input id="sr-week" className="input" type="number" min={1} max={80} value={s.weeklyTargetHours} disabled={!d.canChange}
                        onChange={(e) => setS({ ...s, weeklyTargetHours: num(e.target.value) })} />
                    </Field>
                    <Field label="Missed days back" htmlFor="sr-back" hint="Days a student may add later">
                      <input id="sr-back" className="input" type="number" min={0} max={31} value={s.backfillDays} disabled={!d.canChange}
                        onChange={(e) => setS({ ...s, backfillDays: num(e.target.value) })} />
                    </Field>
                  </div>
                  <div>
                    <p className="small bold" style={{ marginBottom: 6 }}>Hours count by</p>
                    <Chips label="Hours count by" value={s.countBy} onChange={(v) => d.canChange && setS({ ...s, countBy: v })}
                      options={[{ value: 'CLOCK', label: 'Clock-in and out' }, { value: 'SCHEDULE', label: 'Class schedule' }]} />
                    <p className="tiny muted" style={{ marginTop: 6 }}>
                      {s.countBy === 'CLOCK' ? 'Students clock in when they arrive and out when they leave. An instructor confirms the hours.'
                        : 'Students tap I\'m here on class days and get the scheduled hours. An instructor confirms them.'}
                    </p>
                  </div>
                  {s.countBy === 'SCHEDULE' && (
                    <div>
                      <p className="small bold" style={{ marginBottom: 6 }}>Class hours by day</p>
                      <div className="sch-week">
                        {DAYS.map((day) => (
                          <Field key={day} label={DAY_LABEL[day]} htmlFor={`sr-${day}`}>
                            <input id={`sr-${day}`} className="input" type="number" min={0} max={16} value={s.schedule[day] ?? 0} disabled={!d.canChange}
                              onChange={(e) => setS({ ...s, schedule: { ...s.schedule, [day]: num(e.target.value) } })} />
                          </Field>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="grid-2">
                    <Field label="What you call your course" htmlFor="sr-prog" hint="Shown to staff and students, e.g. Internship or Apprenticeship">
                      <input id="sr-prog" className="input" list="sr-prog-list" maxLength={40} value={s.programmeWord} disabled={!d.canChange}
                        onChange={(e) => setS({ ...s, programmeWord: e.target.value })} />
                      <datalist id="sr-prog-list">
                        {['Programme', 'Course', 'Internship', 'Apprenticeship', 'Training'].map((w) => <option key={w} value={w} />)}
                      </datalist>
                    </Field>
                    <div>
                      <p className="small bold" style={{ marginBottom: 6 }}>When a student finishes, call them</p>
                      <Chips label="Finish word" value={s.finishWord} onChange={(v) => d.canChange && setS({ ...s, finishWord: v })}
                        options={[{ value: 'Completed', label: 'Completed' }, { value: 'Graduated', label: 'Graduated' }]} />
                    </div>
                  </div>
                  <div className="stack" style={{ gap: 6 }}>
                    <p className="small bold">Who sees which students</p>
                    <Toggle label="Instructors see only their own students" checked={s.ownStudentsOnly} disabled={!d.canChange}
                      onChange={(v) => setS({ ...s, ownStudentsOnly: v })} />
                    <p className="tiny muted">
                      Off: every instructor sees every student. On: an instructor sees only the students they mentor, in Students, the tracker,
                      attendance, grading and approvals. Instructors whose role may add and remove students still see everyone. Help requests on the floor stay open to all.
                    </p>
                  </div>
                  {s.updatedByName && <p className="tiny muted">Last changed by {s.updatedByName}</p>}
                  {d.canChange && (
                    <div><button className="btn btn-primary" disabled={saveRules.isPending} onClick={() => saveRules.mutate()}>Save rules</button></div>
                  )}
                </div>
              </Card>
            </Section>
            <Section title="Learning roadmap" count={stages.length}
              action={d.canChange && stages.length < 12 ? (
                <button className="btn btn-ghost btn-sm" onClick={() => setStages((l) => [...l, { id: -Date.now(), name: '', description: '', hoursTarget: null }])}>
                  <Plus size={16} /> Add a stage
                </button>
              ) : undefined}>
              <Card>
                <div className="stack">
                  <p className="tiny muted">Instructors move each student from stage to stage. "From hours" is optional: it shows when a student has enough hours for the next stage.</p>
                  {stages.map((x, i) => (
                    <div key={x.id} className="sch-stage-edit">
                      <span className="sch-dot" aria-hidden>{i + 1}</span>
                      <div className="grow stack" style={{ minWidth: 0, gap: 6 }}>
                        <input className="input" aria-label={`Stage ${i + 1} name`} placeholder="Stage name" maxLength={80} value={x.name} disabled={!d.canChange}
                          onChange={(e) => setStage(i, { name: e.target.value })} />
                        <input className="input" aria-label={`Stage ${i + 1} description`} placeholder="What happens in this stage (optional)" maxLength={300}
                          value={x.description ?? ''} disabled={!d.canChange} onChange={(e) => setStage(i, { description: e.target.value })} />
                      </div>
                      <input className="input sch-hours" type="number" min={0} aria-label={`Stage ${i + 1} from hours`} placeholder="From h" disabled={!d.canChange}
                        value={x.hoursTarget ?? ''} onChange={(e) => setStage(i, { hoursTarget: e.target.value === '' ? null : Number(e.target.value) })} />
                      {d.canChange && (
                        <div className="row" style={{ gap: 2 }}>
                          <button className="icon-btn" disabled={i === 0} onClick={() => moveStage(i, -1)} aria-label={`Move ${x.name || 'stage'} earlier`}><ArrowUp size={16} /></button>
                          <button className="icon-btn" disabled={i === stages.length - 1} onClick={() => moveStage(i, 1)} aria-label={`Move ${x.name || 'stage'} later`}><ArrowDown size={16} /></button>
                          <button className="icon-btn" disabled={stages.length === 1} onClick={() => setStages((l) => l.filter((_, j) => j !== i))}
                            aria-label={`Remove ${x.name || 'stage'}`}><Trash2 size={16} /></button>
                        </div>
                      )}
                    </div>
                  ))}
                  {d.canChange && (
                    <div>
                      <button className="btn btn-primary" disabled={saveRoadmap.isPending || stages.some((x) => !x.name.trim())} onClick={() => saveRoadmap.mutate()}>Save roadmap</button>
                      <p className="tiny muted" style={{ marginTop: 6 }}>Students on a stage you remove go back to the first stage until an instructor moves them.</p>
                    </div>
                  )}
                </div>
              </Card>
            </Section>
          </div>
        )}
      </Load>
    </>
  );
}
