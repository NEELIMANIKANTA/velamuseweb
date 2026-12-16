// Students of a school, current and past, and each student's place at the school: active, on hold,
// completed (or graduated) or withdrawn. Nothing is deleted: finishing or leaving keeps every hour and record,
// lists the student under Past students, and can be undone with Restore.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, GraduationCap, History, Mail, PauseCircle, PlayCircle, QrCode, RotateCcw, Search, UserMinus, UserPlus, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { longDate } from '@/lib/format';
import { Avatar, Banner, Card, Chips, Empty, Field, Load, Modal, PageHeader, Pill, Section, Spinner, useToast, type Tone } from '@/components/ui';
import { AddStudentModal, ImportStudentsModal, ShareLink, SignUps, useJoinLink } from './addStudents';
import { teamPath, useSalonChoice } from '../manager/shared';

// ------------------------------------------------------------------ types

export type EnrolmentStatus = 'WAITING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'WITHDRAWN';

export interface Enrolment {
  status: EnrolmentStatus;
  label: string;
  past: boolean;
  programme: string | null;
  startDate: string | null;
  finishedOn: string | null;
  statusSince: string | null;
  statusReason: string | null;
  statusByName: string | null;
  programmeWord: string;
  finishWord: string;
}

interface EnrolmentEvent {
  id: number;
  from: EnrolmentStatus | null;
  fromLabel: string | null;
  to: EnrolmentStatus;
  toLabel: string;
  effectiveOn: string | null;
  reason: string | null;
  byName: string | null;
  at: string;
}

interface EnrolmentDetail extends Enrolment {
  userId: number;
  fullName: string;
  accountActive: boolean;
  needsPassword: boolean;
  history: EnrolmentEvent[];
  canChange: boolean;
}

interface StudentRow {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  status: EnrolmentStatus;
  label: string;
  programme: string | null;
  startDate: string | null;
  finishedOn: string | null;
  statusSince: string | null;
  statusReason: string | null;
  mentorName: string | null;
  doneHours: number;
  requiredHours: number;
  percent: number;
}

interface StudentList {
  salonId: number;
  programmeWord: string;
  finishWord: string;
  counts: Record<string, number>;
  students: StudentRow[];
  canChange: boolean;
}

export const STATUS_TONE: Record<EnrolmentStatus, Tone> = {
  WAITING: 'info',
  ACTIVE: 'ok',
  ON_HOLD: 'warn',
  COMPLETED: 'dark',
  WITHDRAWN: 'neutral',
};

const hrs = (n: number) => `${Math.round(n * 10) / 10} h`;

// ------------------------------------------------------------------ the Students page

type Tab = 'CURRENT' | 'ON_HOLD' | 'PAST' | 'SIGNUPS';
type PastFilter = 'PAST' | 'COMPLETED' | 'WITHDRAWN';

export function Students() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { admin, salonId, picker } = useSalonChoice(user);
  const [tab, setTab] = useState<Tab>('CURRENT');
  const [past, setPast] = useState<PastFilter>('PAST');
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(text.trim()), 300);
    return () => window.clearTimeout(t);
  }, [text]);
  const status = tab === 'PAST' ? past : tab === 'SIGNUPS' ? 'CURRENT' : tab;
  const q = useQuery({
    queryKey: ['school', 'students', salonId ?? 'mine', status, search],
    queryFn: () => {
      const p = new URLSearchParams({ status });
      if (admin && salonId != null) p.set('salonId', String(salonId));
      if (search) p.set('q', search);
      return api.get<StudentList>(`/school/students?${p}`);
    },
    enabled: !admin || salonId !== undefined,
    placeholderData: (prev) => prev,
  });
  const c = q.data?.counts;
  const manage = !!q.data?.canChange;
  const pick = admin ? salonId : undefined;
  const joinLink = useJoinLink(pick, manage);
  const waiting = joinLink.data?.pending ?? 0;
  const finish = q.data?.finishWord ?? 'Completed';
  // People who manage the team open the full person page; everyone else opens the student's hours.
  const access = useAccess();
  const open = (id: number) => navigate(admin || access.can('TEAM_MANAGE') ? `${teamPath(user)}/${id}` : `/app/attendance/${id}`);

  return (
    <>
      <PageHeader eyebrow={admin ? 'Schools' : 'Academy'} title="Students"
        sub="Everyone at your school: current students, students on hold, and past students who finished or left. Nothing is ever deleted."
        actions={<div className="row wrap" style={{ gap: 8 }}>
          {picker}
          {manage && <>
            <button className="btn btn-ghost" onClick={() => setImporting(true)}><FileSpreadsheet size={16} /> Import</button>
            <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Add student</button>
          </>}
        </div>} />
      <AddStudentModal open={adding} onClose={() => setAdding(false)} salonId={pick} />
      <ImportStudentsModal open={importing} onClose={() => setImporting(false)} salonId={pick} />
      <div className="stack-lg">
        {manage && waiting > 0 && tab !== 'SIGNUPS' && (
          <Banner tone="info">
            <span className="grow">{waiting} new sign-up{waiting === 1 ? ' is' : 's are'} waiting for your approval.</span>
            <button className="btn btn-sm btn-primary" onClick={() => setTab('SIGNUPS')}>Review</button>
          </Banner>
        )}
        <div className="row wrap" style={{ gap: 10, justifyContent: 'space-between' }}>
          <Chips label="Students" value={tab} onChange={setTab}
            options={[
              { value: 'CURRENT', label: `Current${c ? ` (${c.CURRENT})` : ''}` },
              { value: 'ON_HOLD', label: `On hold${c ? ` (${c.ON_HOLD})` : ''}` },
              { value: 'PAST', label: `Past students${c ? ` (${c.PAST})` : ''}` },
              ...(manage ? [{ value: 'SIGNUPS' as Tab, label: <span className="row" style={{ gap: 6 }}><QrCode size={15} aria-hidden="true" /> Sign-ups{waiting ? ` (${waiting})` : ''}</span> }] : []),
            ]} />
          {tab !== 'SIGNUPS' && <div role="search" style={{ position: 'relative', minWidth: 260 }}>
            <Search size={18} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 14, color: 'var(--soft)' }} />
            <input className="input" type="search" placeholder="Search name, email, phone" aria-label="Search students"
              style={{ paddingLeft: 42 }} value={text} onChange={(e) => setText(e.target.value)} />
          </div>}
        </div>
        {tab === 'SIGNUPS' ? <SignUps salonId={pick} /> : <>
        {tab === 'PAST' && (
          <Chips label="Past students" value={past} onChange={setPast}
            options={[
              { value: 'PAST', label: 'All past' },
              { value: 'COMPLETED', label: `${finish}${c ? ` (${c.COMPLETED})` : ''}` },
              { value: 'WITHDRAWN', label: `Withdrawn${c ? ` (${c.WITHDRAWN})` : ''}` },
            ]} />
        )}
        <Load q={q}>
          {(d) => d.students.length === 0 ? (
            <Empty icon={tab === 'PAST' ? <GraduationCap size={40} /> : <Users size={40} />}
              title={search ? 'No students match' : tab === 'PAST' ? 'No past students yet' : tab === 'ON_HOLD' ? 'No one is on hold' : 'No students yet'}
              message={tab === 'PAST' ? `Students you mark ${finish.toLowerCase()} or withdraw appear here, with all their hours and records.`
                : tab === 'CURRENT' && !search && manage ? 'Add students one by one, from a CSV or Excel file, or share your registration link.' : undefined}
              action={tab === 'CURRENT' && !search && manage ? <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Add student</button> : undefined} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>{d.programmeWord}</th>
                    <th>Status</th>
                    <th>Started</th>
                    <th>{tab === 'PAST' ? 'Finished' : 'Since'}</th>
                    <th>Mentor</th>
                    <th>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {d.students.map((s) => (
                    <tr key={s.userId} className="clickable" onClick={() => open(s.userId)}>
                      <td>
                        <span className="row" style={{ gap: 10 }}>
                          <Avatar name={s.fullName} url={s.avatarUrl} size={32} />
                          <span style={{ minWidth: 0 }}>
                            <span className="bold small" style={{ display: 'block' }}>{s.fullName}</span>
                            <span className="tiny muted">{s.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="small">{s.programme ?? <span className="muted">–</span>}</td>
                      <td>
                        <Pill tone={STATUS_TONE[s.status]}>{s.label}</Pill>
                        {s.statusReason && s.status !== 'ACTIVE' && <span className="tiny muted" style={{ display: 'block', maxWidth: 200 }}>{s.statusReason}</span>}
                      </td>
                      <td className="small">{s.startDate ? longDate(s.startDate) : <span className="muted">–</span>}</td>
                      <td className="small">{tab === 'PAST' ? longDate(s.finishedOn) : s.statusSince ? longDate(s.statusSince) : '–'}</td>
                      <td className="small">{s.mentorName ?? <span className="muted">None</span>}</td>
                      <td className="small num" style={{ whiteSpace: 'nowrap' }}>{hrs(s.doneHours)} of {s.requiredHours} h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Load>
        </>}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ one student's place at the school

type Action = { to: EnrolmentStatus; label: string; icon: React.ReactNode; danger?: boolean; primary?: boolean };

function actionsFor(e: EnrolmentDetail): Action[] {
  const finish: Action = { to: 'COMPLETED', label: `Mark ${e.finishWord.toLowerCase()}`, icon: <GraduationCap size={16} /> };
  const withdraw: Action = { to: 'WITHDRAWN', label: 'Withdraw', icon: <UserMinus size={16} />, danger: true };
  switch (e.status) {
    case 'ACTIVE':
      return [{ to: 'ON_HOLD', label: 'Put on hold', icon: <PauseCircle size={16} /> }, finish, withdraw];
    case 'ON_HOLD':
      return [{ to: 'ACTIVE', label: 'Make active again', icon: <PlayCircle size={16} />, primary: true }, finish, withdraw];
    case 'COMPLETED':
    case 'WITHDRAWN':
      return [{ to: 'ACTIVE', label: 'Restore as a current student', icon: <RotateCcw size={16} />, primary: true }];
    default:
      return [];
  }
}

/** Status, programme, dates and the full history of a student's place at the school, with the changes the viewer may make. */
export function EnrolmentCard({ userId }: { userId: number }) {
  const q = useQuery({
    queryKey: ['school', 'enrolment', userId],
    queryFn: () => api.get<EnrolmentDetail>(`/school/students/${userId}/enrolment`),
  });
  const [acting, setActing] = useState<Action | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [welcome, setWelcome] = useState<{ link?: string; days?: number; message: string } | null>(null);
  const toast = useToast();
  const resend = useMutation({
    mutationFn: () => api.post<{ emailSent: boolean; setPasswordLink?: string; linkDays?: number; message: string }>(`/school/students/${userId}/welcome`),
    onSuccess: (r) => {
      if (r.emailSent) toast(r.message);
      else setWelcome({ link: r.setPasswordLink, days: r.linkDays, message: r.message });
    },
    onError: (err) => toast(errorText(err), true),
  });
  if (q.isLoading) return <Card><Spinner /></Card>;
  if (!q.data) return null;
  const e = q.data;
  const actions = e.canChange ? actionsFor(e) : [];
  return (
    <Section title="Place at the school">
      <Card>
        <div className="stack">
          <div className="row wrap" style={{ gap: 10 }}>
            <Pill tone={STATUS_TONE[e.status]}>{e.label}</Pill>
            {e.programme && <span className="small">{e.programmeWord}: <span className="bold">{e.programme}</span></span>}
          </div>
          <div className="list">
            <Row label="Started" value={e.startDate ? longDate(e.startDate) : 'Not set'} />
            {e.past && <Row label={e.status === 'COMPLETED' ? e.finishWord : 'Left on'} value={longDate(e.finishedOn)} />}
            {e.status === 'ON_HOLD' && e.statusSince && <Row label="On hold since" value={longDate(e.statusSince)} />}
            {e.statusReason && <Row label="Reason" value={e.statusReason} />}
            {e.statusByName && e.status !== 'ACTIVE' && <Row label="Changed by" value={e.statusByName} />}
            {e.past && <Row label="Account" value={e.accountActive ? 'On (they have another role)' : 'Off'} />}
            {e.needsPassword && !e.past && <Row label="Sign-in" value="Hasn't chosen a password yet" />}
          </div>
          {e.canChange && e.needsPassword && !e.past && (
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn btn-sm btn-ghost" disabled={resend.isPending} onClick={() => resend.mutate()}><Mail size={16} /> Send the welcome email again</button>
            </div>
          )}
          {actions.length > 0 && (
            <div className="row wrap" style={{ gap: 8 }}>
              {actions.map((a) => (
                <button key={a.to} className={`btn btn-sm ${a.primary ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setActing(a)}
                  style={a.danger ? { color: 'var(--danger-text)', borderColor: 'var(--danger)' } : undefined}>
                  {a.icon} {a.label}
                </button>
              ))}
            </div>
          )}
          {e.history.length > 0 && (
            <div>
              <button className="btn btn-text btn-sm" style={{ paddingLeft: 0 }} onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
                <History size={16} /> {showHistory ? 'Hide history' : `History (${e.history.length})`}
              </button>
              {showHistory && (
                <div className="list" style={{ marginTop: 6 }}>
                  {e.history.map((h) => (
                    <div key={h.id} className="list-row" style={{ alignItems: 'flex-start' }}>
                      <div className="grow">
                        <p className="small bold">{h.fromLabel ? `${h.fromLabel} → ${h.toLabel}` : h.toLabel}{h.effectiveOn ? ` · ${longDate(h.effectiveOn)}` : ''}</p>
                        <p className="tiny muted">{[h.byName, longDate(h.at), h.reason].filter(Boolean).join(' · ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>
      <StatusModal detail={e} action={acting} onClose={() => setActing(null)} />
      <Modal open={!!welcome} onClose={() => setWelcome(null)} title="Share the welcome link"
        actions={<button className="btn btn-primary" onClick={() => setWelcome(null)}>Done</button>}>
        {welcome && <div className="stack"><p className="small">{welcome.message}</p>{welcome.link && <ShareLink link={welcome.link} days={welcome.days} />}</div>}
      </Modal>
    </Section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="list-row between">
      <span className="small muted">{label}</span>
      <span className="small bold" style={{ textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function StatusModal({ detail, action, onClose }: { detail: EnrolmentDetail; action: Action | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [date, setDate] = useState('');
  useEffect(() => {
    if (!action) return;
    setReason('');
    setDate(new Date().toLocaleDateString('en-CA'));
  }, [action]);
  const m = useMutation({
    mutationFn: () => api.post<EnrolmentDetail>(`/school/students/${detail.userId}/status`,
      { status: action?.to, reason: reason.trim() || null, date: action?.to === 'COMPLETED' || action?.to === 'WITHDRAWN' ? date || null : null }),
    onSuccess: (d) => {
      qc.setQueryData(['school', 'enrolment', detail.userId], d);
      qc.invalidateQueries({ queryKey: ['school'] });
      qc.invalidateQueries({ queryKey: ['manager'] });
      toast(`${d.fullName} is now ${d.label.toLowerCase()}`);
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  if (!action) return null;
  const needsReason = action.to === 'ON_HOLD' || action.to === 'WITHDRAWN';
  const dated = action.to === 'COMPLETED' || action.to === 'WITHDRAWN';
  const goingPast = dated;
  return (
    <Modal open={!!action} onClose={onClose} title={`${action.label}: ${detail.fullName}`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className={`btn ${action.danger ? 'btn-danger' : 'btn-primary'}`} disabled={m.isPending || (needsReason && reason.trim().length < 3)}
          onClick={() => m.mutate()}>{action.label}</button>
      </>}>
      <div className="stack">
        {dated && (
          <Field label={action.to === 'COMPLETED' ? `${detail.finishWord} on` : 'Left on'} htmlFor="en-date">
            <input id="en-date" className="input" type="date" value={date} max={new Date().toLocaleDateString('en-CA')}
              min={detail.startDate ?? undefined} onChange={(e) => setDate(e.target.value)} />
          </Field>
        )}
        <Field label={needsReason ? 'Reason' : 'Note (optional)'} htmlFor="en-reason"
          hint={needsReason ? 'Kept in the student\'s history, e.g. medical leave, moved away, didn\'t return.' : undefined}>
          <textarea id="en-reason" className="input" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <p className="tiny muted">
          {goingPast
            ? 'Nothing is deleted. Their hours, grades and records stay, they move to Past students, and you can restore them any time. Their account is turned off unless they have another role, such as client.'
            : action.to === 'ON_HOLD'
              ? 'They can still sign in and see their hours, but can\'t clock in or add hours until you make them active again. If they are clocked in now, they are clocked out.'
              : 'They become a current student again and can sign in and clock in as usual.'}
        </p>
      </div>
    </Modal>
  );
}
