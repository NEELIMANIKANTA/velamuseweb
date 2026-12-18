// Students of a school, current and past, and each student's place at the school: active, on hold,
// completed (or graduated) or withdrawn. Nothing is deleted: finishing or leaving keeps every hour and record,
// lists the student under Past students, and can be undone with Restore.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, GraduationCap, UserCog, History, Mail, PauseCircle, PlayCircle, QrCode, RotateCcw, Search, UserMinus, UserPlus, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { longDate } from '@/lib/format';
import { Avatar, Banner, Card, Chips, Empty, Field, Load, Modal, PageHeader, Pill, Section, Spinner, useToast, type Tone } from '@/components/ui';
import { AddStudentModal, ImportStudentsModal, ShareLink, SignUps, useJoinLink } from './addStudents';
import { AssignModal, MoveModal, useAssignOptions, type AssignPerson } from './assignStudents';
import { useMentorWords } from '@/lib/features';
import { useSchoolChoice } from '../manager/shared';
import { downloadFile } from '@/lib/download';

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
  /** At another school now: this record is read-only. */
  nowAt?: string | null;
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
  mentorUserId: number | null;
  mentorName: string | null;
  mentorLeft: boolean;
  classIds: number[];
  classes: string[];
  doneHours: number;
  requiredHours: number;
  percent: number;
  projected: string | null;
  /** At another school now (one login across schools): their record here is read-only. */
  nowAt?: string | null;
}

interface StudentList {
  salonId: number;
  programmeWord: string;
  finishWord: string;
  counts: Record<string, number>;
  students: StudentRow[];
  canChange: boolean;
  needsMentor: number;
  mentorLeft: number;
  canAssignMentors: boolean;
  canAssignClasses: boolean;
  programmes: string[];
  signupsWaiting: number;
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

type Tab = 'ACTIVE' | 'SIGNUPS' | 'ON_HOLD' | 'PAST';
type PastFilter = 'PAST' | 'COMPLETED' | 'WITHDRAWN';

export function Students() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { admin, salonId, picker } = useSchoolChoice(user);
  const [tab, setTabState] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    return t === 'waiting' ? 'SIGNUPS' : t === 'past' ? 'PAST' : t === 'on-hold' ? 'ON_HOLD' : 'ACTIVE';
  });
  const [past, setPast] = useState<PastFilter>('PAST');
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [params, setParams] = useSearchParams();
  const mentorFilter = params.get('mentor') ?? '';
  const classFilter = params.get('class') ?? '';
  const setTab = (t: Tab) => {
    setTabState(t);
    if (params.has('tab')) { const n = new URLSearchParams(params); n.delete('tab'); setParams(n, { replace: true }); }
  };
  const programmeFilter = params.get('programme') ?? '';
  const monthFilter = params.get('month') ?? '';
  const filtered = !!(mentorFilter || classFilter || programmeFilter || monthFilter);
  const setFilter = (key: 'mentor' | 'class' | 'programme' | 'month', v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(key, v); else n.delete(key);
    setParams(n, { replace: true });
    setPicked([]);
  };
  const [picked, setPicked] = useState<number[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [moving, setMoving] = useState<AssignPerson | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(text.trim()), 300);
    return () => window.clearTimeout(t);
  }, [text]);
  const status = tab === 'PAST' ? past : tab === 'SIGNUPS' ? 'ACTIVE' : tab;
  const listParams = () => {
    const p = new URLSearchParams({ status });
    if (admin && salonId != null) p.set('salonId', String(salonId));
    if (search) p.set('q', search);
    if (mentorFilter) p.set('mentor', mentorFilter);
    if (classFilter) p.set('classId', classFilter);
    if (programmeFilter) p.set('programme', programmeFilter);
    if (monthFilter) p.set('startMonth', monthFilter);
    return p;
  };
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const exportList = async () => {
    setExporting(true);
    try {
      await downloadFile(`/school/students/export?${listParams()}`, 'vela-students.xlsx');
      toast('Downloaded. Open it in Excel or Google Sheets.');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setExporting(false);
    }
  };
  const q = useQuery({
    queryKey: ['school', 'students', salonId ?? 'mine', status, search, mentorFilter, classFilter, programmeFilter, monthFilter],
    queryFn: () => api.get<StudentList>(`/school/students?${listParams()}`),
    enabled: !admin || salonId !== undefined,
    placeholderData: (prev) => prev,
  });
  const c = q.data?.counts;
  const manage = !!q.data?.canChange;
  const pick = admin ? salonId : undefined;
  const joinLink = useJoinLink(pick, manage);
  const waiting = joinLink.data?.pending ?? q.data?.signupsWaiting ?? 0;
  const finish = q.data?.finishWord ?? 'Completed';
  // Everyone opens the student's own page, with everything about them.
  const open = (id: number) => navigate(`/app/students/${id}`);
  const w = useMentorWords(pick ?? user?.salonId);
  const canAssign = !!q.data && (q.data.canAssignMentors || q.data.canAssignClasses);
  const opts = useAssignOptions(pick, canAssign);
  const rows = q.data?.students ?? [];
  const pickedRows = rows.filter((s) => picked.includes(s.userId));
  const allPicked = rows.length > 0 && rows.every((s) => picked.includes(s.userId));
  const toggle = (id: number) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  useEffect(() => { setPicked([]); }, [tab, past, search, salonId]);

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
              { value: 'ACTIVE', label: `Active${c ? ` (${c.ACTIVE})` : ''}` },
              ...(manage ? [{ value: 'SIGNUPS' as Tab, label: <span className="row" style={{ gap: 6 }}><QrCode size={15} aria-hidden="true" /> Waiting approval ({waiting + (c?.WAITING ?? 0)})</span> }] : []),
              { value: 'ON_HOLD', label: `On hold${c ? ` (${c.ON_HOLD})` : ''}` },
              { value: 'PAST', label: `Past students${c ? ` (${c.PAST})` : ''}` },
            ]} />
          {tab !== 'SIGNUPS' && <div role="search" style={{ position: 'relative', minWidth: 260 }}>
            <Search size={18} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 14, color: 'var(--soft)' }} />
            <input className="input" type="search" placeholder="Search name, email, phone" aria-label="Search students"
              style={{ paddingLeft: 42 }} value={text} onChange={(e) => setText(e.target.value)} />
          </div>}
        </div>
        {tab !== 'SIGNUPS' && q.data?.canAssignMentors && q.data.mentorLeft > 0 && mentorFilter !== 'LEFT' && (
          <Banner tone="warn">
            <span className="grow">
              {q.data.mentorLeft} student{q.data.mentorLeft === 1 ? ' needs' : 's need'} a new {w.mentor}: their {w.mentor} no longer teaches here.
            </span>
            <button className="btn btn-sm btn-primary" onClick={() => { setTab('ACTIVE'); setFilter('mentor', 'LEFT'); }}>Show them</button>
          </Banner>
        )}
        {tab !== 'SIGNUPS' && mentorFilter === 'LEFT' && (opts.data?.left.length ?? 0) > 0 && (
          <Banner tone="warn">
            <span className="grow">Move all of a former {w.mentor}'s students at once, or pick students below and assign them.</span>
            {opts.data!.left.map((l) => (
              <button key={l.userId} className="btn btn-sm btn-ghost" onClick={() => setMoving(l)}>Move {l.fullName}'s {l.students} student{l.students === 1 ? '' : 's'}</button>
            ))}
          </Banner>
        )}
        {tab !== 'SIGNUPS' && q.data && (
          <div className="row wrap" style={{ gap: 10 }}>
            {(q.data.programmes.length > 0 || programmeFilter) && (
              <label className="row small" style={{ gap: 8 }}>
                <span className="muted">{q.data.programmeWord}</span>
                <select className="input" style={{ width: 'auto', minWidth: 170 }} aria-label={`Filter by ${q.data.programmeWord.toLowerCase()}`} value={programmeFilter}
                  onChange={(e) => setFilter('programme', e.target.value)}>
                  <option value="">All</option>
                  {q.data.programmes.map((p) => <option key={p} value={p}>{p}</option>)}
                  {programmeFilter && programmeFilter !== 'NONE' && !q.data.programmes.some((p) => p.toLowerCase() === programmeFilter.toLowerCase()) && <option value={programmeFilter}>{programmeFilter}</option>}
                  <option value="NONE">No {q.data.programmeWord.toLowerCase()}</option>
                </select>
              </label>
            )}
            <label className="row small" style={{ gap: 8 }}>
              <span className="muted">Started in</span>
              <input className="input" type="month" style={{ width: 'auto' }} aria-label="Filter by start month" value={monthFilter}
                onChange={(e) => setFilter('month', e.target.value)} />
            </label>
            {opts.data && <>
            <label className="row small" style={{ gap: 8 }}>
              <span className="muted">{w.Mentor}</span>
              <select className="input" style={{ width: 'auto', minWidth: 190 }} aria-label={`Filter by ${w.mentor}`} value={mentorFilter}
                onChange={(e) => setFilter('mentor', e.target.value)}>
                <option value="">Everyone</option>
                <option value="NONE">No {w.mentor}{q.data && mentorFilter === '' && tab === 'ACTIVE' ? ` (${q.data.needsMentor})` : ''}</option>
                {(opts.data.left.length > 0 || mentorFilter === 'LEFT') && <option value="LEFT">{w.Mentor} left</option>}
                {opts.data.instructors.map((i) => <option key={i.userId} value={i.userId}>{i.fullName} ({i.students})</option>)}
              </select>
            </label>
            {opts.data.classes.length > 0 && (
              <label className="row small" style={{ gap: 8 }}>
                <span className="muted">Class</span>
                <select className="input" style={{ width: 'auto', minWidth: 170 }} aria-label="Filter by class" value={classFilter}
                  onChange={(e) => setFilter('class', e.target.value)}>
                  <option value="">All classes</option>
                  {opts.data.classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.students})</option>)}
                </select>
              </label>
            )}
            </>}
            {filtered && (
              <button className="btn btn-text btn-sm" onClick={() => { const n = new URLSearchParams(params); ['mentor', 'class', 'programme', 'month'].forEach((k) => n.delete(k)); setParams(n, { replace: true }); }}>
                Clear filters
              </button>
            )}
            <span className="grow" />
            <button className="btn btn-ghost btn-sm" disabled={exporting || q.data.students.length === 0} onClick={exportList}>
              <Download size={16} /> {exporting ? 'Exporting…' : 'Export to Excel'}
            </button>
          </div>
        )}
        {canAssign && picked.length > 0 && tab !== 'SIGNUPS' && (
          <div className="banner info" role="region" aria-label="Selected students" style={{ position: 'sticky', top: 72, zIndex: 5 }}>
            <span className="grow bold small">{picked.length} selected</span>
            <button className="btn btn-sm btn-primary" onClick={() => setAssigning(true)}><UserCog size={16} /> Assign</button>
            <button className="btn btn-sm btn-ghost" onClick={() => setPicked([])}>Clear</button>
          </div>
        )}
        <AssignModal open={assigning} onClose={() => setAssigning(false)} students={pickedRows} salonId={pick} onDone={() => setPicked([])} />
        <MoveModal open={!!moving} onClose={() => setMoving(null)} from={moving} salonId={pick} />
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
              title={search || filtered ? 'No students match' : tab === 'PAST' ? 'No past students yet' : tab === 'ON_HOLD' ? 'No one is on hold' : 'No students yet'}
              message={tab === 'PAST' ? `Students you mark ${finish.toLowerCase()} or withdraw appear here, with all their hours and records.`
                : tab === 'ACTIVE' && !search && !filtered && manage ? 'Add students one by one, from a CSV or Excel file, or share your registration link.' : undefined}
              action={tab === 'ACTIVE' && !search && !filtered && manage ? <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Add student</button> : undefined} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    {canAssign && (
                      <th style={{ width: 36 }}>
                        <input type="checkbox" aria-label="Select all students shown" checked={allPicked}
                          onChange={() => setPicked(allPicked ? [] : rows.map((s) => s.userId))} />
                      </th>
                    )}
                    <th>Student</th>
                    <th>{d.programmeWord}</th>
                    <th>Status</th>
                    <th>Started</th>
                    <th>{tab === 'PAST' ? 'Finished' : 'Since'}</th>
                    <th>{w.Mentor} and classes</th>
                    <th>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {d.students.map((s) => (
                    <tr key={s.userId} className="clickable" onClick={() => open(s.userId)} aria-selected={picked.includes(s.userId) || undefined}>
                      {canAssign && (
                        <td onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" aria-label={`Select ${s.fullName}`} checked={picked.includes(s.userId)} onChange={() => toggle(s.userId)} />
                        </td>
                      )}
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
                        {s.nowAt && <span className="tiny bold" style={{ display: 'block', maxWidth: 200 }}>Now at {s.nowAt}</span>}
                      </td>
                      <td className="small">{s.startDate ? longDate(s.startDate) : <span className="muted">–</span>}</td>
                      <td className="small">{tab === 'PAST' ? longDate(s.finishedOn) : s.statusSince ? longDate(s.statusSince) : '–'}</td>
                      <td className="small">
                        {s.mentorLeft ? <Pill tone="warn">{s.mentorName} left</Pill> : s.mentorName ?? <span className="muted">None</span>}
                        {s.classes.length > 0 && <span className="tiny muted" style={{ display: 'block' }}>{s.classes.join(', ')}</span>}
                      </td>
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
            {e.past && <Row label="Account" value={e.nowAt ? `On (at ${e.nowAt} now)` : e.accountActive ? 'On (they have another role)' : 'Off'} />}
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
