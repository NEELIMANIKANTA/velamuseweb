// Student tracking: the instructor's assignment tracker, one student's progress, practical services
// (mannequin, mock or real client) with goals and skill grades, and the student's own "My services".
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ArrowLeft, Check, ClipboardList, GalleryVerticalEnd, Pencil, Plus, Scissors, Trash2, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { useSchoolChoice } from '../manager/shared';
import {
  Avatar, Card, Chips, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Segmented, Stat, useToast, type Tone,
} from '@/components/ui';
import { monthDay } from './shared';
import { usePlacementChoices } from './placements';

// ------------------------------------------------------------------ types

export type Setting = 'MANNEQUIN' | 'MOCK' | 'CLIENT';
export const SETTING_LABEL: Record<Setting, string> = { MANNEQUIN: 'Mannequin', MOCK: 'Mock / model', CLIENT: 'Real client' };

export interface ServiceEntry {
  id: number;
  studentId: number;
  studentName: string | null;
  service: string;
  setting: Setting;
  performedOn: string;
  quantity: number;
  source: 'MANUAL' | 'PRACTICE' | 'CONSULTATION';
  status: 'PENDING' | 'CONFIRMED';
  note: string | null;
  addedByName: string | null;
  confirmedByName: string | null;
  createdAt: string;
  canChange: boolean;
  placementId?: number | null;
  /** Done at a partner salon on placement (the salon confirms it). */
  placeName?: string | null;
}

export interface ServiceRow {
  name: string;
  goal: number | null;
  today: number;
  week: number;
  month: number;
  total: number;
  mannequin: number;
  mock: number;
  client: number;
  pending: number;
  listed: boolean;
  skill?: { level: number; label: string; note: string | null; byName: string | null; at: string } | null;
}

export interface ServicesSummary {
  studentId: number;
  studentName: string;
  today: string;
  services: ServiceRow[];
  totals: { today: number; week: number; month: number; total: number; pending: number };
  goalPercent: number | null;
  entries: ServiceEntry[];
  canRecord: boolean;
  skillLevels: string[];
}

export interface TrackerRow {
  userId: number;
  fullName: string;
  email: string;
  classes: string[];
  assigned: number;
  completed: number;
  submitted: number;
  graded: number;
  waiting: number;
  overdue: number;
  averageGrade: number | null;
  services: number;
  servicesPending: number;
  goalPercent: number | null;
  lastActivity: string | null;
}

interface Tracker {
  today: string;
  classes: { id: number; name: string }[];
  students: TrackerRow[];
  hasGoals: boolean;
}

interface AssignmentRow {
  id: number;
  lessonTitle: string;
  assignedByName: string | null;
  assignedAt: string;
  dueDate: string | null;
  requirePractice: boolean;
  status: 'NOT_STARTED' | 'STARTED' | 'PRACTICE_DUE' | 'SUBMITTED' | 'GRADED' | 'DONE';
  overdue: boolean;
  grade?: number;
  submittedAt?: string;
}

interface StudentDetail {
  student: { userId: number; fullName: string; email: string; classes: string[] };
  assignments: AssignmentRow[];
  services: ServicesSummary;
}

type Period = 'today' | 'week' | 'month' | 'total';
const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'total', label: 'All time' },
];

const STATUS: Record<AssignmentRow['status'], { label: string; tone: Tone }> = {
  NOT_STARTED: { label: 'Not started', tone: 'neutral' },
  STARTED: { label: 'Started', tone: 'info' },
  PRACTICE_DUE: { label: 'Practice due', tone: 'warn' },
  SUBMITTED: { label: 'Practice sent', tone: 'info' },
  GRADED: { label: 'Graded', tone: 'ok' },
  DONE: { label: 'Done', tone: 'ok' },
};

const SKILL_TONE: Tone[] = ['neutral', 'warn', 'info', 'ok', 'dark'];

export function GoalBar({ value, label }: { value: number | null; label?: string }) {
  if (value == null) return <span className="tiny muted">No goals set</span>;
  return (
    <div className="track-goal" title={label ?? `${value}% of goals`}>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label={label ?? 'Goal progress'}>
        <span style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="tiny bold num">{value}%</span>
    </div>
  );
}

// ------------------------------------------------------------------ tracker (instructors, directors)

export function StaffTracker() {
  const access = useAccess();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { admin, salonId, picker } = useSchoolChoice(user);
  const [cls, setCls] = useState<string>('all');
  useEffect(() => { setCls('all'); }, [salonId]);
  const q = useQuery({
    queryKey: ['staff', 'tracker', salonId ?? 'mine', cls],
    queryFn: () => {
      const p = new URLSearchParams();
      if (admin && salonId != null) p.set('salonId', String(salonId));
      if (cls !== 'all') p.set('classId', cls);
      return api.get<Tracker>(`/academy/tracker${p.toString() ? `?${p}` : ''}`);
    },
    enabled: !admin || salonId != null,
  });
  const canRecord = access.can('PRACTICE_GRADE');
  return (
    <>
      <PageHeader eyebrow="Academy" title="Student tracker"
        sub="Assignments, practice and practical services for each student. Open a student to see details or record services."
        actions={picker} />
      <div className="stack-lg">
        {q.data && q.data.classes.length > 0 && (
          <Chips label="Class" value={cls} onChange={setCls}
            options={[{ value: 'all', label: 'All students' }, ...q.data.classes.map((c) => ({ value: String(c.id), label: c.name }))]} />
        )}
        <Load q={q}>
          {(t) =>
            t.students.length === 0 ? (
              <Empty icon={<Users size={40} />} title={cls === 'all' ? 'No students yet' : 'No students in this class'}
                message="Students of your school appear here with their assignments and services." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th className="num">Assigned</th>
                      <th className="num">Completed</th>
                      <th className="num">Practice sent</th>
                      <th className="num">Graded</th>
                      <th className="num">Overdue</th>
                      <th className="num">Services</th>
                      <th>Goals</th>
                      <th>Last active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.students.map((s) => (
                      <tr key={s.userId} className="clickable" onClick={() => navigate(`/app/tracker/${s.userId}`)}>
                        <td>
                          <Link to={`/app/tracker/${s.userId}`} className="row" style={{ gap: 10, color: 'inherit' }} onClick={(e) => e.stopPropagation()}>
                            <Avatar name={s.fullName} size={32} />
                            <span style={{ minWidth: 0 }}>
                              <span className="bold small" style={{ display: 'block' }}>{s.fullName}</span>
                              {s.classes.length > 0 && <span className="tiny muted">{s.classes.join(', ')}</span>}
                            </span>
                          </Link>
                        </td>
                        <td className="num">{s.assigned}</td>
                        <td className="num">{s.completed}</td>
                        <td className="num">{s.submitted}{s.waiting > 0 && <span className="tiny muted"> ({s.waiting} to grade)</span>}</td>
                        <td className="num">{s.graded}{s.averageGrade != null && <span className="tiny muted"> · avg {s.averageGrade}</span>}</td>
                        <td className="num">{s.overdue > 0 ? <Pill tone="danger">{s.overdue}</Pill> : 0}</td>
                        <td className="num">{s.services}{s.servicesPending > 0 && <span className="tiny muted"> (+{s.servicesPending} waiting)</span>}</td>
                        <td style={{ minWidth: 130 }}><GoalBar value={s.goalPercent} /></td>
                        <td className="tiny muted">{s.lastActivity ? monthDay(s.lastActivity) : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Load>
        {canRecord && <ServicesToConfirm />}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ one student

export function StudentProgress() {
  const { studentId } = useParams();
  const key: QueryKey = ['staff', 'tracker-student', studentId];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<StudentDetail>(`/academy/tracker/students/${studentId}`) });
  const back = (
    <Link to="/app/tracker" className="btn btn-text btn-sm" style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> Student tracker</Link>
  );
  return (
    <Load q={q}>
      {(d) => (
        <>
          {back}
          <PageHeader eyebrow="Student" title={d.student.fullName}
            sub={[d.student.email, d.student.classes.length ? `Class: ${d.student.classes.join(', ')}` : ''].filter(Boolean).join(' · ')}
            actions={<Link to={`/app/portfolio/${d.student.userId}`} className="btn btn-ghost"><GalleryVerticalEnd size={18} /> Portfolio</Link>} />
          <div className="stack-lg">
            <ServicesPanel data={d.services} queryKey={key} staff />
            <Section title="Assignments" count={d.assignments.length}>
              {d.assignments.length === 0 ? (
                <Empty icon={<ClipboardList size={40} />} title="Nothing assigned yet" message="Lessons assigned to this student appear here." />
              ) : (
                <Card>
                  <div className="list">
                    {d.assignments.map((a) => (
                      <div key={a.id} className="list-row">
                        <div className="grow" style={{ minWidth: 0 }}>
                          <p className="bold small">{a.lessonTitle}</p>
                          <p className="tiny muted">
                            {[a.assignedByName ? `From ${a.assignedByName}` : '', a.dueDate ? `Due ${monthDay(a.dueDate)}` : 'No due date',
                              a.requirePractice ? 'Practice asked' : '', a.grade ? `Grade ${a.grade} / 5` : ''].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        {a.overdue && <Pill tone="danger">Overdue</Pill>}
                        <Pill tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Pill>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </Section>
          </div>
        </>
      )}
    </Load>
  );
}

// ------------------------------------------------------------------ student's own page

export function StudentServices() {
  const key: QueryKey = ['student', 'services'];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<ServicesSummary>('/academy/services/me') });
  return (
    <>
      <PageHeader eyebrow="Vela Academy" title="My services"
        sub="Every service you do counts toward your school's goals. Add what you did; your instructor confirms it." />
      <Load q={q}>{(d) => <ServicesPanel data={d} queryKey={key} />}</Load>
    </>
  );
}

// ------------------------------------------------------------------ services panel (shared)

function ServicesPanel({ data, queryKey, staff = false }: { data: ServicesSummary; queryKey: QueryKey; staff?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [period, setPeriod] = useState<Period>('week');
  const [editing, setEditing] = useState<ServiceEntry | 'new' | null>(null);
  const [removing, setRemoving] = useState<ServiceEntry | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey });
    qc.invalidateQueries({ queryKey: ['staff', 'tracker'] });
    qc.invalidateQueries({ queryKey: ['staff', 'services-pending'] });
  };
  const mayAdd = staff ? data.canRecord : true;
  const confirm = useMutation({
    mutationFn: (e: ServiceEntry) => api.post(`/academy/services/log/${e.id}/confirm`),
    onSuccess: () => { toast('Service confirmed'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const remove = useMutation({
    mutationFn: (e: ServiceEntry) => api.del(`/academy/services/log/${e.id}`),
    onSuccess: () => { setRemoving(null); toast('Entry removed'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const skill = useMutation({
    mutationFn: (v: { service: string; level: number }) =>
      api.put<ServicesSummary>('/academy/services/skill', { studentId: data.studentId, service: v.service, level: v.level }),
    onSuccess: () => { toast('Skill grade saved'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });

  const rows = data.services.filter((r) => r.listed || r.total > 0 || r.pending > 0 || r.skill);
  const periodLabel = PERIODS.find((p) => p.value === period)!.label.toLowerCase();
  const names = data.services.filter((r) => r.listed).map((r) => r.name);

  return (
    <>
      <Section title="Practical services" action={mayAdd ? (
        <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> {staff ? 'Record a service' : 'Add a service'}</button>
      ) : undefined}>
        <div className="stack">
          <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
          <div className="grid-4">
            <Stat label={PERIODS.find((p) => p.value === period)!.label} value={data.totals[period]} hint="services counted" />
            <Stat label="All time" value={data.totals.total} hint={`${data.services.reduce((n, r) => n + r.client, 0)} with real clients`} />
            <Stat label="Goals" value={data.goalPercent == null ? '–' : `${data.goalPercent}%`} hint={data.goalPercent == null ? 'No goals set yet' : 'of the school’s goals'} />
            <Stat label="Waiting" value={data.totals.pending} hint={staff ? 'added by the student' : 'for your instructor'} />
          </div>
          <Card>
            <div className="list">
              {rows.map((r) => {
                const count = r[period];
                return (
                  <div key={r.name} className="list-row track-svc">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <p className="bold small">{r.name}</p>
                      <p className="tiny muted">
                        {[r.mannequin ? `Mannequin ${r.mannequin}` : '', r.mock ? `Mock ${r.mock}` : '', r.client ? `Real client ${r.client}` : '',
                          r.pending ? `${r.pending} waiting` : ''].filter(Boolean).join(' · ') || 'None yet'}
                      </p>
                      {r.goal != null && (
                        <div className="track-goal" style={{ marginTop: 6 }}>
                          <div className="progress" role="progressbar" aria-label={`${r.name}: ${r.total} of ${r.goal}`}
                            aria-valuemin={0} aria-valuemax={r.goal} aria-valuenow={Math.min(r.total, r.goal)}>
                            <span style={{ width: `${Math.min(100, (100 * r.total) / r.goal)}%` }} />
                          </div>
                          <span className="tiny muted num">{r.total} of {r.goal}</span>
                        </div>
                      )}
                    </div>
                    <div className="track-svc-side">
                      <span className="num bold" aria-label={`${count} ${periodLabel}`}>{count}</span>
                      <span className="tiny muted">{periodLabel}</span>
                    </div>
                    <div className="track-skill">
                      {staff && data.canRecord ? (
                        <select className="select select-sm" aria-label={`Skill grade for ${r.name}`} value={r.skill?.level ?? 0}
                          disabled={skill.isPending} onChange={(e) => skill.mutate({ service: r.name, level: Number(e.target.value) })}>
                          <option value={0}>Skill: not graded</option>
                          {data.skillLevels.map((l, i) => <option key={l} value={i + 1}>{l}</option>)}
                        </select>
                      ) : r.skill ? (
                        <Pill tone={SKILL_TONE[r.skill.level] ?? 'neutral'}>{r.skill.label}</Pill>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <p className="tiny muted">
            Graded practice and signed real-client consultations count on their own. Skill grades are the instructor’s view of how well a service is done, apart from the counts.
          </p>
        </div>
      </Section>

      <Section title="History" count={data.entries.length}>
        {data.entries.length === 0 ? (
          <Empty icon={<Scissors size={40} />} title="No services yet" message={staff ? 'Services this student does appear here.' : 'Add the services you do, or send practice to be graded.'} />
        ) : (
          <Card>
            <div className="list">
              {data.entries.map((e) => (
                <EntryRow key={e.id} e={e} showStudent={false}
                  onConfirm={staff && data.canRecord && e.status === 'PENDING' ? () => confirm.mutate(e) : undefined}
                  onEdit={e.canChange ? () => setEditing(e) : undefined}
                  onRemove={e.canChange ? () => setRemoving(e) : undefined} />
              ))}
            </div>
          </Card>
        )}
      </Section>

      {editing && (
        <LogModal entry={editing === 'new' ? null : editing} studentId={staff ? data.studentId : null} names={names} today={data.today}
          staff={staff} onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      <Confirm open={!!removing} title="Remove this entry?" danger confirm="Remove" busy={remove.isPending}
        message={removing ? `${removing.quantity} × ${removing.service} on ${monthDay(removing.performedOn)} will no longer count.` : ''}
        onClose={() => setRemoving(null)} onConfirm={() => removing && remove.mutate(removing)} />
    </>
  );
}

function sourceText(e: ServiceEntry): string {
  if (e.source === 'PRACTICE') return 'From graded practice';
  if (e.source === 'CONSULTATION') return 'From a signed client consultation';
  return e.addedByName ? `Added by ${e.addedByName}` : '';
}

function EntryRow({ e, showStudent, onConfirm, onEdit, onRemove }: {
  e: ServiceEntry;
  showStudent: boolean;
  onConfirm?: () => void;
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="list-row">
      {showStudent && <Avatar name={e.studentName} size={34} />}
      <div className="grow" style={{ minWidth: 0 }}>
        <p className="bold small">
          {showStudent && e.studentName ? `${e.studentName}: ` : ''}{e.quantity > 1 ? `${e.quantity} × ` : ''}{e.service}
        </p>
        <p className="tiny muted">
          {[monthDay(e.performedOn), SETTING_LABEL[e.setting], e.placeName ? `at ${e.placeName}` : '', sourceText(e),
            e.status === 'CONFIRMED' && e.confirmedByName && e.source === 'MANUAL' && e.confirmedByName !== e.addedByName ? `Confirmed by ${e.confirmedByName}` : '']
            .filter(Boolean).join(' · ')}
        </p>
        {e.note && <p className="tiny">{e.note}</p>}
      </div>
      <Pill tone={e.status === 'PENDING' ? 'warn' : 'ok'}>{e.status === 'PENDING' ? 'Waiting' : 'Counted'}</Pill>
      {onConfirm && !(e.placeName && e.status === 'PENDING') && <button className="btn btn-primary btn-sm" onClick={onConfirm}><Check size={16} /> Confirm</button>}
      {onConfirm && e.placeName && e.status === 'PENDING' && <span className="tiny muted">{e.placeName} confirms</span>}
      {onEdit && <button className="icon-btn" aria-label={`Edit ${e.service} on ${monthDay(e.performedOn)}`} onClick={onEdit}><Pencil size={16} /></button>}
      {onRemove && <button className="icon-btn" aria-label={`Remove ${e.service} on ${monthDay(e.performedOn)}`} onClick={onRemove}><Trash2 size={16} /></button>}
    </div>
  );
}

const OTHER = '__other__';

function LogModal({ entry, studentId, names, today, staff, onClose, onSaved }: {
  entry: ServiceEntry | null;
  studentId: number | null;
  names: string[];
  today: string;
  staff: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const startListed = !entry || names.includes(entry.service);
  const [choice, setChoice] = useState(entry ? (startListed ? entry.service : OTHER) : '');
  const [other, setOther] = useState(entry && !startListed ? entry.service : '');
  const [setting, setSetting] = useState<Setting>(entry?.setting ?? 'MANNEQUIN');
  const [date, setDate] = useState(entry?.performedOn ?? today);
  const [qty, setQty] = useState(String(entry?.quantity ?? 1));
  const [note, setNote] = useState(entry?.note ?? '');
  // a student on placement can log a service done at the salon (the salon confirms it)
  const placements = usePlacementChoices(!staff && !entry);
  const [place, setPlace] = useState('');
  const service = choice === OTHER ? other.trim() : choice;
  const n = Number(qty);
  const valid = !!service && Number.isInteger(n) && n >= 1 && n <= 50 && !!date && date <= today;
  const save = useMutation({
    mutationFn: () => {
      const body = { studentId, service, setting, performedOn: date, quantity: n, note: note.trim(), placementId: place ? Number(place) : null };
      return entry ? api.put(`/academy/services/log/${entry.id}`, body) : api.post('/academy/services/log', body);
    },
    onSuccess: () => {
      const at = placements.find((p) => String(p.id) === place);
      toast(entry ? 'Entry saved' : staff ? 'Service recorded' : at ? `Added. ${at.salonName} will confirm it.` : 'Added. Your instructor will confirm it.');
      onSaved();
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={entry ? 'Edit service' : staff ? 'Record a service' : 'Add a service'} actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
      </>
    }>
      <div className="stack">
        <Field label="Service" htmlFor="svc-name">
          <select id="svc-name" className="select" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="" disabled>Pick a service</option>
            {names.map((x) => <option key={x} value={x}>{x}</option>)}
            <option value={OTHER}>Something else…</option>
          </select>
        </Field>
        {choice === OTHER && (
          <Field label="Name it" htmlFor="svc-other">
            <input id="svc-other" className="input" maxLength={80} value={other} onChange={(e) => setOther(e.target.value)} placeholder="e.g. Braids" />
          </Field>
        )}
        {placements.length > 0 && (
          <Field label="Done at" htmlFor="svc-place">
            <select id="svc-place" className="select" value={place} onChange={(e) => setPlace(e.target.value)}>
              <option value="">My school</option>
              {placements.map((p) => <option key={p.id} value={p.id}>{p.salonName} (placement)</option>)}
            </select>
          </Field>
        )}
        <Field label="Where" htmlFor="svc-setting">
          <Segmented label="Where" value={setting} onChange={setSetting}
            options={(Object.keys(SETTING_LABEL) as Setting[]).map((s) => ({ value: s, label: SETTING_LABEL[s] }))} />
        </Field>
        <div className="grid-2">
          <Field label="Date" htmlFor="svc-date">
            <input id="svc-date" type="date" className="input" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="How many" htmlFor="svc-qty" hint="1 to 50">
            <input id="svc-qty" type="number" inputMode="numeric" min={1} max={50} className="input" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (optional)" htmlFor="svc-note">
          <input id="svc-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Clinic floor, station 4" />
        </Field>
        {!staff && <p className="tiny muted">It counts once {place ? placements.find((p) => String(p.id) === place)?.salonName ?? 'the salon' : 'your instructor'} confirms it.</p>}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ services waiting for an instructor

export function ServicesToConfirm() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['staff', 'services-pending'],
    queryFn: () => api.get<ServiceEntry[]>('/academy/services/pending').catch(() => [] as ServiceEntry[]),
  });
  const [removing, setRemoving] = useState<ServiceEntry | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['staff', 'services-pending'] });
    qc.invalidateQueries({ queryKey: ['staff', 'tracker'] });
    qc.invalidateQueries({ queryKey: ['staff', 'tracker-student'] });
  };
  const confirm = useMutation({
    mutationFn: (e: ServiceEntry) => api.post(`/academy/services/log/${e.id}/confirm`),
    onSuccess: () => { toast('Service confirmed'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const remove = useMutation({
    mutationFn: (e: ServiceEntry) => api.del(`/academy/services/log/${e.id}`),
    onSuccess: () => { setRemoving(null); toast('Entry removed'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const list = q.data ?? [];
  return (
    <Section title="Services to confirm" count={list.length}>
      {list.length === 0 ? (
        <Empty icon={<Check size={40} />} title="Nothing to confirm" message="Services students add themselves appear here until you confirm them." />
      ) : (
        <Card>
          <div className="list">
            {list.map((e) => (
              <EntryRow key={e.id} e={e} showStudent onConfirm={() => confirm.mutate(e)} onRemove={() => setRemoving(e)} />
            ))}
          </div>
        </Card>
      )}
      <Confirm open={!!removing} title="Remove this entry?" danger confirm="Remove" busy={remove.isPending}
        message={removing ? `${removing.studentName}'s ${removing.quantity} × ${removing.service} will be removed.` : ''}
        onClose={() => setRemoving(null)} onConfirm={() => removing && remove.mutate(removing)} />
    </Section>
  );
}

