// The clinic floor: students and stylists ask for help from their station and keep processing timers;
// instructors (and salon managers or chosen senior stylists) see help requests, every timer and the
// approvals waiting on one Floor dashboard.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Check, ClipboardCheck, Footprints, Eye, LifeBuoy, Minus, Pause, Play, Plus, RotateCcw, Timer, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { navFor } from '@/shell/nav';
import { Avatar, Card, Chips, Empty, Field, Load, Modal, PageHeader, Pill, Section, Stat, Switch, useToast, type Tone } from '@/components/ui';

// ------------------------------------------------------------------ types

type HelpStatus = 'OPEN' | 'SEEN' | 'ON_THE_WAY' | 'DONE' | 'CANCELLED';

export interface HelpRequest {
  id: number;
  requesterUserId: number;
  requesterName: string;
  requesterRole: 'STUDENT' | 'STYLIST';
  station: string | null;
  need: string;
  needLabel: string;
  note: string | null;
  urgent: boolean;
  status: HelpStatus;
  responderName: string | null;
  mine: boolean;
  createdAt: string;
  waitingSeconds: number;
}

interface MyHelp {
  active: HelpRequest | null;
  recent: HelpRequest[];
  lastStation: string | null;
  canAsk: boolean;
  needs: { value: string; label: string }[];
}

type TimerStatus = 'RUNNING' | 'PAUSED' | 'RANG';

export interface FloorTimer {
  id: number;
  label: string;
  station: string | null;
  ownerUserId: number;
  ownerName: string;
  createdByName: string;
  mine: boolean;
  setByOther: boolean;
  status: TimerStatus;
  durationSeconds: number;
  remainingSeconds: number;
  warnMinutes: number;
  canChange: boolean;
}

interface FloorData {
  counts: { help: number; urgent: number; timersRunning: number; timersDue: number; approvals: number };
  help: HelpRequest[];
  timers: FloorTimer[];
  approvals: {
    canApprove: boolean;
    canGrade: boolean;
    consultations: { id: string; clientName: string | null; service: string | null; requestedByName: string | null; requestedAt: string }[];
    practiceToGrade: { id: number; studentName: string; title: string | null; activity: string | null; createdAt: string }[];
    practiceToGradeCount: number;
    servicesToConfirm: number;
  };
  people: { userId: number; fullName: string; role: 'STUDENT' | 'STYLIST' }[];
}

const HELP_STATUS: Record<HelpStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Waiting', tone: 'warn' },
  SEEN: { label: 'Seen', tone: 'info' },
  ON_THE_WAY: { label: 'On the way', tone: 'ok' },
  DONE: { label: 'Done', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

const PRESETS: { label: string; minutes: number; warn: number }[] = [
  { label: 'Colour check', minutes: 5, warn: 0 },
  { label: 'Rinse', minutes: 20, warn: 0 },
  { label: 'Colour processing', minutes: 35, warn: 5 },
  { label: 'Toner', minutes: 15, warn: 2 },
  { label: 'Lightener check', minutes: 10, warn: 0 },
  { label: 'Deep conditioning', minutes: 10, warn: 0 },
];

const REMINDERS = [0, 1, 2, 5, 10];

// ------------------------------------------------------------------ small helpers

/** Re-renders every second while mounted, for countdowns. */
function useTick(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

export function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

function waited(seconds: number) {
  const m = Math.floor(seconds / 60);
  return m < 1 ? 'just now' : m === 1 ? '1 min' : `${m} min`;
}

/** A short two-note chime when a timer ends while the page is open. */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.25 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.24);
    });
    window.setTimeout(() => ctx.close(), 800);
  } catch {
    /* no sound available */
  }
}

/** Seconds left on a timer now, counting down from when the list was loaded. */
function leftNow(t: FloorTimer, loadedAt: number, now: number) {
  if (t.status !== 'RUNNING') return t.status === 'PAUSED' ? t.remainingSeconds : 0;
  return Math.max(0, t.remainingSeconds - (now - loadedAt) / 1000);
}

// ------------------------------------------------------------------ "Help & timers" (students and stylists)

export function HelpTimers() {
  return (
    <>
      <PageHeader eyebrow="On the floor" title="Help & timers"
        sub="Ask for help from your station, and keep track of processing times." />
      <div className="staff-academy">
        <div className="stack-lg"><AskHelp /></div>
        <div className="stack-lg"><MyTimers /></div>
      </div>
    </>
  );
}

function AskHelp() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['floor', 'help-mine'], queryFn: () => api.get<MyHelp>('/floor/help/mine'), refetchInterval: 10_000 });
  const [station, setStation] = useState<string | null>(null);
  const [need, setNeed] = useState('TECHNIQUE');
  const [note, setNote] = useState('');
  const [urgent, setUrgent] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['floor', 'help-mine'] });
  const ask = useMutation({
    mutationFn: () => api.post('/floor/help', { station: (station ?? q.data?.lastStation ?? '').trim(), need, note: note.trim(), urgent }),
    onSuccess: () => { toast('Help request sent'); setNote(''); setUrgent(false); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const cancel = useMutation({
    mutationFn: (id: number) => api.post(`/floor/help/${id}/cancel`),
    onSuccess: () => { toast('Request cancelled'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Section title="Ask for help">
      <Load q={q}>
        {(d) => {
          if (!d.canAsk) return <Card><p className="small muted">Help requests are sent by students and stylists.</p></Card>;
          if (d.active) return <ActiveHelp r={d.active} cancelling={cancel.isPending} onCancel={() => cancel.mutate(d.active!.id)} />;
          const st = station ?? d.lastStation ?? '';
          const valid = !!need && (need !== 'OTHER' || note.trim().length > 0);
          return (
            <Card>
              <div className="stack">
                <p className="small muted">Your instructor (or manager) gets it at once, and you'll see when they're on the way.</p>
                <Field label="Station (optional)" htmlFor="help-station">
                  <input id="help-station" className="input" maxLength={20} value={st} onChange={(e) => setStation(e.target.value)} placeholder="e.g. 7" />
                </Field>
                <Field label="What do you need?">
                  <Chips label="What do you need?" value={need} onChange={setNeed} options={d.needs.map((n) => ({ value: n.value, label: n.label }))} />
                </Field>
                <Field label={need === 'OTHER' ? 'Note' : 'Note (optional)'} htmlFor="help-note">
                  <input id="help-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Checking foil placement" />
                </Field>
                <div className="row between">
                  <div>
                    <p className="bold small">Urgent</p>
                    <p className="tiny muted">Only when it can't wait, like a client reaction.</p>
                  </div>
                  <Switch checked={urgent} onChange={setUrgent} label="Urgent" />
                </div>
                <button className={`btn ${urgent ? 'btn-danger' : 'btn-primary'}`} disabled={!valid || ask.isPending} onClick={() => ask.mutate()}>
                  <LifeBuoy size={18} /> {ask.isPending ? 'Sending…' : urgent ? 'Ask for urgent help' : 'Ask for help'}
                </button>
              </div>
            </Card>
          );
        }}
      </Load>
    </Section>
  );
}

function ActiveHelp({ r, cancelling, onCancel }: { r: HelpRequest; cancelling: boolean; onCancel: () => void }) {
  const steps: { label: string; done: boolean }[] = [
    { label: 'Sent', done: true },
    { label: r.responderName && r.status !== 'OPEN' ? `Seen by ${r.responderName}` : 'Seen', done: r.status !== 'OPEN' },
    { label: 'On the way', done: r.status === 'ON_THE_WAY' },
  ];
  return (
    <Card>
      <div className="stack">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <p className="bold">{r.needLabel}{r.station ? ` · Station ${r.station}` : ''}</p>
          <div className="row">
            {r.urgent && <Pill tone="danger">Urgent</Pill>}
            <Pill tone={HELP_STATUS[r.status].tone}>{HELP_STATUS[r.status].label}</Pill>
          </div>
        </div>
        {r.note && <p className="small">{r.note}</p>}
        <ol className="floor-steps" aria-label="Request progress">
          {steps.map((s) => (
            <li key={s.label} className={s.done ? 'done' : ''}>
              <span className="dot">{s.done ? <Check size={14} /> : null}</span>{s.label}
            </li>
          ))}
        </ol>
        <p className="tiny muted">
          {r.status === 'ON_THE_WAY' ? `${r.responderName ?? 'Help'} is coming to you.` : `Asked ${waited(r.waitingSeconds)}${r.waitingSeconds >= 60 ? ' ago' : ''}.`}
        </p>
        <button className="btn btn-ghost" disabled={cancelling} onClick={onCancel}>
          <X size={16} /> {r.status === 'ON_THE_WAY' ? "I'm fine now, cancel" : 'Cancel request'}
        </button>
      </div>
    </Card>
  );
}

function MyTimers() {
  const q = useQuery({ queryKey: ['floor', 'timers-mine'], queryFn: () => api.get<FloorTimer[]>('/floor/timers/mine'), refetchInterval: 15_000 });
  return (
    <>
      <Section title="Start a timer">
        <Card><TimerForm people={null} /></Card>
      </Section>
      <Section title="My timers" count={q.data?.length}>
        <Load q={q}>
          {(list) => list.length === 0
            ? <Empty icon={<Timer size={40} />} title="No timers running" message="Start one above, like Colour check or Rinse." />
            : <Card><div className="list">{list.map((t) => <TimerRow key={t.id} t={t} loadedAt={q.dataUpdatedAt} showOwner={!t.mine} />)}</div></Card>}
        </Load>
      </Section>
    </>
  );
}

/** Start a timer: for yourself, or (on the Floor dashboard) for a student or stylist. */
function TimerForm({ people, onDone }: { people: FloorData['people'] | null; onDone?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [minutes, setMinutes] = useState('');
  const [warn, setWarn] = useState(0);
  const [station, setStation] = useState('');
  const [forUser, setForUser] = useState('');
  const n = Number(minutes);
  const valid = label.trim().length > 0 && Number.isInteger(n) && n >= 1 && n <= 600;
  const start = useMutation({
    mutationFn: () => api.post('/floor/timers', {
      label: label.trim(), minutes: n, warnMinutes: warn, station: station.trim(), forUserId: forUser ? Number(forUser) : null,
    }),
    onSuccess: () => {
      const who = people?.find((p) => String(p.userId) === forUser);
      toast(who ? `Timer started for ${who.fullName}` : 'Timer started');
      setLabel(''); setMinutes(''); setWarn(0);
      qc.invalidateQueries({ queryKey: ['floor'] });
      onDone?.();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="Common timers">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="chip" aria-pressed={label === p.label}
            onClick={() => { setLabel(p.label); setMinutes(String(p.minutes)); setWarn(p.warn); }}>
            {p.label} · {p.minutes}m
          </button>
        ))}
      </div>
      {people && (
        <Field label="For" htmlFor="timer-person">
          <select id="timer-person" className="select" value={forUser} onChange={(e) => setForUser(e.target.value)}>
            <option value="">Myself</option>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.fullName} ({p.role === 'STUDENT' ? 'student' : 'stylist'})</option>)}
          </select>
        </Field>
      )}
      <div className="grid-2">
        <Field label="Name" htmlFor="timer-label">
          <input id="timer-label" className="input" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Colour check" />
        </Field>
        <Field label="Minutes" htmlFor="timer-minutes">
          <input id="timer-minutes" type="number" inputMode="numeric" min={1} max={600} className="input" value={minutes}
            onChange={(e) => setMinutes(e.target.value)} placeholder="1 to 600" />
        </Field>
      </div>
      <div className="grid-2">
        <Field label="Reminder" htmlFor="timer-warn">
          <select id="timer-warn" className="select" value={warn} onChange={(e) => setWarn(Number(e.target.value))}>
            {REMINDERS.map((m) => <option key={m} value={m}>{m === 0 ? 'Only when time is up' : `${m} min before`}</option>)}
          </select>
        </Field>
        <Field label="Station (optional)" htmlFor="timer-station">
          <input id="timer-station" className="input" maxLength={20} value={station} onChange={(e) => setStation(e.target.value)} placeholder="e.g. 7" />
        </Field>
      </div>
      <button className="btn btn-primary" disabled={!valid || start.isPending} onClick={() => start.mutate()}>
        <Play size={16} /> {start.isPending ? 'Starting…' : 'Start timer'}
      </button>
    </div>
  );
}

function TimerRow({ t, loadedAt, showOwner }: { t: FloorTimer; loadedAt: number; showOwner: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const now = useTick();
  const left = leftNow(t, loadedAt, now);
  const due = t.status === 'RANG' || (t.status === 'RUNNING' && left <= 0);
  const rang = useRef(t.status === 'RANG');
  useEffect(() => {
    if (due && !rang.current) {
      rang.current = true;
      chime();
      // the server marks it due within a few seconds
      window.setTimeout(() => qc.invalidateQueries({ queryKey: ['floor'] }), 4000);
    }
    if (!due) rang.current = false;
  }, [due, qc]);
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      path === 'clear' ? api.del(`/floor/timers/${t.id}`) : api.post(`/floor/timers/${t.id}/${path}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['floor'] }),
    onError: (e) => toast(errorText(e), true),
  });
  const pct = t.durationSeconds > 0 ? Math.min(100, Math.max(0, 100 - (left / t.durationSeconds) * 100)) : 100;
  const who = [showOwner ? t.ownerName : null, t.station ? `Station ${t.station}` : null, t.setByOther ? `Set by ${t.createdByName}` : null,
    t.warnMinutes > 0 ? `Reminder ${t.warnMinutes} min before` : null].filter(Boolean).join(' · ');
  const busy = act.isPending;
  return (
    <div className={`list-row floor-timer ${due ? 'due' : ''}`}>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <p className="bold small">{t.label}</p>
          <span className={`floor-clock ${due ? 'due' : ''}`} aria-label={`${t.label}: ${due ? "time's up" : `${clock(left)} left`}`}>
            {due ? "Time's up" : clock(left)}
          </span>
        </div>
        {who && <p className="tiny muted">{who}</p>}
        <div className="progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
        {t.canChange && (
          <div className="row floor-timer-actions">
            {t.status === 'PAUSED' && <Pill tone="warn">Paused</Pill>}
            <button className="btn btn-ghost btn-sm" disabled={busy || due} aria-label={`Take 5 minutes off ${t.label}`}
              onClick={() => act.mutate({ path: 'adjust', body: { minutes: -5 } })}><Minus size={14} /> 5</button>
            <button className="btn btn-ghost btn-sm" disabled={busy} aria-label={`Add 5 minutes to ${t.label}`}
              onClick={() => act.mutate({ path: 'adjust', body: { minutes: 5 } })}><Plus size={14} /> 5</button>
            {t.status === 'RUNNING' && !due && (
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act.mutate({ path: 'pause' })}><Pause size={14} /> Pause</button>
            )}
            {t.status === 'PAUSED' && (
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act.mutate({ path: 'resume' })}><Play size={14} /> Resume</button>
            )}
            {due && (
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act.mutate({ path: 'restart' })}><RotateCcw size={14} /> Restart</button>
            )}
            <button className="btn btn-ghost btn-sm" disabled={busy} aria-label={`Clear ${t.label}`} onClick={() => act.mutate({ path: 'clear' })}>
              <X size={14} /> {due ? 'Done' : 'Clear'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Floor dashboard (instructors, managers, senior stylists)

export function FloorDashboard() {
  const { user } = useAuth();
  const { can } = useAccess();
  const q = useQuery({ queryKey: ['floor', 'dashboard'], queryFn: () => api.get<FloorData>('/floor/dashboard'), refetchInterval: 10_000 });
  const [setting, setSetting] = useState(false);
  const paths = navFor(user?.activeRole).map((n) => n.path);
  const approvePath = ['today', 'salon', 'approvals', 'consult'].find((p) => paths.includes(p)) ?? 'consult';
  const academy = paths.includes('academy') ? '/app/academy' : null;
  return (
    <>
      <PageHeader eyebrow="Clinic floor" title="Floor"
        sub="Help requests, timers and approvals in one place. It updates on its own every few seconds."
        actions={<button className="btn btn-primary" onClick={() => setSetting(true)}><AlarmClock size={18} /> Set a timer</button>} />
      <Load q={q}>
        {(d) => (
          <div className="stack-lg">
            <div className="grid-4">
              <Stat label="Help requests" value={d.counts.help} hint={d.counts.urgent ? `${d.counts.urgent} urgent` : 'None urgent'} />
              <Stat label="Timers running" value={d.counts.timersRunning} />
              <Stat label="Time's up" value={d.counts.timersDue} hint={d.counts.timersDue ? 'Check these stations' : undefined} />
              <Stat label="Approvals waiting" value={d.counts.approvals} />
            </div>
            <div className="staff-academy">
              <div className="stack-lg">
                <Section title="Help requests" count={d.help.length}>
                  {d.help.length === 0
                    ? <Empty icon={<LifeBuoy size={40} />} title="No one is waiting" message="When a student or stylist asks for help, it shows here at once." />
                    : <Card><div className="list">{d.help.map((r) => <HelpRow key={r.id} r={r} />)}</div></Card>}
                </Section>
                <Section title="Timers on the floor" count={d.timers.length}>
                  {d.timers.length === 0
                    ? <Empty icon={<Timer size={40} />} title="No timers running" message="Timers students and stylists start, and ones you set for them, show here." />
                    : <Card><div className="list">{d.timers.map((t) => <TimerRow key={t.id} t={t} loadedAt={q.dataUpdatedAt} showOwner />)}</div></Card>}
                </Section>
              </div>
              <div className="stack-lg">
                <Section title="Approvals waiting" count={d.counts.approvals}>
                  <Card>
                    <div className="list">
                      {d.approvals.canApprove && (
                        d.approvals.consultations.length === 0
                          ? <p className="list-row small muted">No consultations waiting for approval.</p>
                          : d.approvals.consultations.map((c) => (
                            <Link key={c.id} to={`/app/${approvePath}`} className="list-row clickable" style={{ textDecoration: 'none', color: 'inherit' }}>
                              <Avatar name={c.requestedByName} size={34} />
                              <div className="grow" style={{ minWidth: 0 }}>
                                <p className="bold small">{c.requestedByName ?? 'Student'}: {c.service ?? 'Consultation'}</p>
                                <p className="tiny muted">{c.clientName ? `Client ${c.clientName} · ` : ''}Waiting for approval</p>
                              </div>
                              <Pill tone="warn">Approve</Pill>
                            </Link>
                          ))
                      )}
                      {d.approvals.canGrade && d.approvals.practiceToGrade.map((s) => (
                        <Link key={`p${s.id}`} to={academy ?? '#'} className="list-row clickable" style={{ textDecoration: 'none', color: 'inherit' }}>
                          <Avatar name={s.studentName} size={34} />
                          <div className="grow" style={{ minWidth: 0 }}>
                            <p className="bold small">{s.studentName}: {s.title ?? s.activity ?? 'Practice'}</p>
                            <p className="tiny muted">Practice to grade</p>
                          </div>
                          <Pill tone="info">Grade</Pill>
                        </Link>
                      ))}
                      {d.approvals.canGrade && d.approvals.practiceToGradeCount > d.approvals.practiceToGrade.length && (
                        <p className="list-row tiny muted">and {d.approvals.practiceToGradeCount - d.approvals.practiceToGrade.length} more practice videos</p>
                      )}
                      {d.approvals.canGrade && d.approvals.servicesToConfirm > 0 && (
                        <Link to={academy ?? '#'} className="list-row clickable" style={{ textDecoration: 'none', color: 'inherit' }}>
                          <ClipboardCheck size={22} />
                          <p className="grow bold small">{d.approvals.servicesToConfirm} service{d.approvals.servicesToConfirm === 1 ? '' : 's'} to confirm</p>
                          <Pill tone="info">Confirm</Pill>
                        </Link>
                      )}
                      {!d.approvals.canApprove && !d.approvals.canGrade && <p className="list-row small muted">Your role doesn't include approvals.</p>}
                      {d.approvals.canGrade && d.approvals.practiceToGrade.length === 0 && d.approvals.servicesToConfirm === 0 && (
                        <p className="list-row small muted">No practice or services waiting.</p>
                      )}
                    </div>
                  </Card>
                </Section>
              </div>
            </div>
            {setting && (
              <Modal open onClose={() => setSetting(false)} title="Set a timer">
                <TimerForm people={can('FLOOR_HELP') ? d.people : null} onDone={() => setSetting(false)} />
              </Modal>
            )}
          </div>
        )}
      </Load>
    </>
  );
}

function HelpRow({ r }: { r: HelpRequest }) {
  const qc = useQueryClient();
  const toast = useToast();
  const step = useMutation({
    mutationFn: (s: 'seen' | 'on-the-way' | 'done') => api.post(`/floor/help/${r.id}/${s}`),
    onSuccess: (_d, s) => {
      toast(s === 'done' ? 'Marked as done' : s === 'seen' ? `${r.requesterName} knows you've seen it` : `${r.requesterName} knows you're on the way`);
      qc.invalidateQueries({ queryKey: ['floor'] });
    },
    onError: (e) => { toast(errorText(e), true); qc.invalidateQueries({ queryKey: ['floor'] }); },
  });
  return (
    <div className={`list-row floor-help ${r.urgent ? 'urgent' : ''}`}>
      <Avatar name={r.requesterName} size={38} />
      <div className="grow" style={{ minWidth: 0 }}>
        <p className="bold small">
          {r.requesterName}{r.station ? ` · Station ${r.station}` : ''}
        </p>
        <p className="tiny muted">
          {[r.needLabel, r.requesterRole === 'STUDENT' ? 'Student' : 'Stylist', `waiting ${waited(r.waitingSeconds)}`,
            r.responderName && r.status !== 'OPEN' ? `${HELP_STATUS[r.status].label} · ${r.responderName}` : null].filter(Boolean).join(' · ')}
        </p>
        {r.note && <p className="tiny">{r.note}</p>}
        <div className="row floor-timer-actions">
          {r.urgent && <Pill tone="danger">Urgent</Pill>}
          <Pill tone={HELP_STATUS[r.status].tone}>{HELP_STATUS[r.status].label}</Pill>
          {r.status === 'OPEN' && (
            <button className="btn btn-ghost btn-sm" disabled={step.isPending} onClick={() => step.mutate('seen')}><Eye size={14} /> Seen</button>
          )}
          {r.status !== 'ON_THE_WAY' && (
            <button className="btn btn-primary btn-sm" disabled={step.isPending} onClick={() => step.mutate('on-the-way')}><Footprints size={14} /> On my way</button>
          )}
          <button className="btn btn-ghost btn-sm" disabled={step.isPending} onClick={() => step.mutate('done')}><Check size={14} /> Done</button>
        </div>
      </div>
    </div>
  );
}
