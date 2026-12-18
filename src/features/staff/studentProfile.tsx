// One page with everything about a student: their place at the school and its history, instructor and classes,
// hours and roadmap, practice and grades, services, consultations, leave, portfolio, and a log of every change.
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Clock, ListChecks, UserCog } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, longDate } from '@/lib/format';
import { useMentorWords } from '@/lib/features';
import { Avatar, Banner, Card, Empty, Load, PageHeader, Pill, Section, Stat, toneFor } from '@/components/ui';
import { teamPath } from '../manager/shared';
import { EnrolmentCard, STATUS_TONE, type Enrolment, type EnrolmentStatus } from './students';
import { HoursStats, RoadmapView, type StudentPage } from './school';

interface Change { at: string | null; what: string; note: string | null; byName: string | null; kind: string }

interface Profile extends Enrolment {
  userId: number;
  /** Set when the student has moved on to another school: their record here is kept as it is, read-only. */
  nowAt?: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  joinedAt: string | null;
  salonId: number | null;
  accountActive: boolean;
  canSeeAccount: boolean;
  mentor: { userId: number; fullName: string; left: boolean } | null;
  classes: string[];
  practice: {
    submitted: number; waiting: number; graded: number; averageGrade: number | null;
    recent: { id: number; title: string | null; activity: string | null; status: string; grade: number | null; feedback: string | null; gradedByName: string | null; at: string }[];
    skills: { service: string; level: number; note: string | null; gradedByName: string | null; at: string | null }[];
  };
  services: {
    confirmed: number; onClients: number; waiting: number;
    byService: { service: string; count: number }[];
    recent: { id: number; service: string; on: string; setting: string | null; count: number; status: string | null }[];
  };
  consultations: {
    total: number; signed: number;
    recent: { id: string; at: string; clientName: string | null; service: string | null; signed: boolean; supervision: string | null; practice: boolean }[];
  };
  leave: {
    daysOffThisYear: number; waiting: number;
    recent: { id: number; type: string | null; from: string; to: string; status: string; reason: string | null; decidedByName: string | null }[];
  };
  portfolio: {
    total: number; shared: number;
    recent: { id: number; title: string | null; serviceName: string | null; category: string | null; shared: boolean; at: string }[];
  };
  changes: Change[];
}

const cap = (s: string | null | undefined) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '');
const SETTING: Record<string, string> = { MANNEQUIN: 'Mannequin', MOCK: 'Mock', CLIENT: 'Client' };

function Rows<T>({ items, empty, render }: { items: T[]; empty: string; render: (x: T) => React.ReactNode }) {
  if (items.length === 0) return <p className="small muted">{empty}</p>;
  return <div className="list">{items.map(render)}</div>;
}

export function StudentProfile() {
  const { studentId } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['school', 'profile', studentId], queryFn: () => api.get<Profile>(`/school/students/${studentId}/profile`) });
  const hours = useQuery({ queryKey: ['school', 'student', studentId], queryFn: () => api.get<StudentPage>(`/school/students/${studentId}`), retry: false });
  const w = useMentorWords(q.data?.salonId ?? user?.salonId);

  return (
    <Load q={q}>
      {(d) => (
        <>
          <Link to="/app/students" className="btn btn-text btn-sm" style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> Students</Link>
          <PageHeader eyebrow="Student"
            title={<span className="row" style={{ gap: 14 }}><Avatar name={d.fullName} url={d.avatarUrl} size={48} />{d.fullName}</span>}
            sub={[d.email, d.phone].filter(Boolean).join(' · ')}
            actions={<div className="row wrap" style={{ gap: 8 }}>
              <Link className="btn btn-ghost btn-sm" to={`/app/attendance/${d.userId}`}><Clock size={16} /> Hours & attendance</Link>
              {!d.nowAt && <Link className="btn btn-ghost btn-sm" to={`/app/tracker/${d.userId}`}><ListChecks size={16} /> Lessons & services</Link>}
              {d.canSeeAccount && <Link className="btn btn-ghost btn-sm" to={`${teamPath(user)}/${d.userId}`}><UserCog size={16} /> Account & role</Link>}
            </div>} />
          <div className="stack-lg">
            {d.nowAt && (
              <Banner tone="info"><span>{d.fullName} is at {d.nowAt} now. Their record here is kept as it is, and only {d.nowAt} can change their place there.</span></Banner>
            )}
            <div className="grid-2" style={{ alignItems: 'start' }}>
              <EnrolmentCard userId={d.userId} />
              <Section title={`${w.Mentor} and classes`}>
                <Card>
                  <dl className="stack" style={{ margin: 0 }}>
                    <Fact label={w.Mentor}>
                      {d.mentor ? <>{d.mentor.fullName}{d.mentor.left && <> <Pill tone="warn">left</Pill></>}</> : <span className="muted">None yet</span>}
                    </Fact>
                    <Fact label="Classes">{d.classes.length ? d.classes.join(', ') : <span className="muted">None</span>}</Fact>
                    <Fact label="Account made">{d.joinedAt ? longDate(d.joinedAt) : '–'}</Fact>
                  </dl>
                </Card>
              </Section>
            </div>

            <Section title="Hours and roadmap" action={<Link className="small" to={`/app/attendance/${d.userId}`}>Open hours</Link>}>
              {hours.data ? (
                <div className="stack">
                  <HoursStats h={hours.data.hours} />
                  <Card><RoadmapView r={hours.data.roadmap} /></Card>
                </div>
              ) : <p className="small muted">{hours.isLoading ? 'Loading hours…' : 'Hours aren\'t available for your role.'}</p>}
            </Section>

            <Section title="Practice and grades" action={!d.nowAt && <Link className="small" to={`/app/tracker/${d.userId}`}>Open</Link>}>
              <div className="grid-4">
                <Stat label="Practice sent" value={d.practice.submitted} />
                <Stat label="Waiting for a grade" value={d.practice.waiting} />
                <Stat label="Graded" value={d.practice.graded} />
                <Stat label="Average grade" value={d.practice.averageGrade ?? '–'} />
              </div>
              <div className="grid-2" style={{ marginTop: 14, alignItems: 'start' }}>
                <Card>
                  <h3 className="bold" style={{ margin: "0 0 8px", fontSize: 15 }}>Skill levels</h3>
                  <Rows items={d.practice.skills} empty="No skill levels given yet." render={(g) => (
                    <div key={g.service} className="list-row">
                      <span className="grow"><span className="bold small">{g.service}</span>{g.note && <span className="tiny muted" style={{ display: 'block' }}>{g.note}</span>}</span>
                      <Pill tone="info">Level {g.level}</Pill>
                    </div>
                  )} />
                </Card>
                <Card>
                  <h3 className="bold" style={{ margin: "0 0 8px", fontSize: 15 }}>Latest practice</h3>
                  <Rows items={d.practice.recent} empty="No practice sent yet." render={(s) => (
                    <div key={s.id} className="list-row">
                      <span className="grow">
                        <span className="bold small">{s.title || s.activity || 'Practice'}</span>
                        <span className="tiny muted" style={{ display: 'block' }}>{longDate(s.at)}{s.gradedByName ? ` · graded by ${s.gradedByName}` : ''}</span>
                      </span>
                      {s.status === 'GRADED' ? <Pill tone="ok">{s.grade != null ? `${s.grade}` : 'Graded'}</Pill> : <Pill tone="warn">Waiting</Pill>}
                    </div>
                  )} />
                </Card>
              </div>
            </Section>

            <Section title="Services">
              <div className="grid-4">
                <Stat label="Services done" value={d.services.confirmed} />
                <Stat label="On real clients" value={d.services.onClients} />
                <Stat label="Waiting to confirm" value={d.services.waiting} />
                <Stat label="Most done" value={d.services.byService[0]?.service ?? '–'} hint={d.services.byService[0] ? `${d.services.byService[0].count} times` : undefined} />
              </div>
              <Card style={{ marginTop: 14 }}>
                <Rows items={d.services.recent} empty="No services recorded yet." render={(l) => (
                  <div key={l.id} className="list-row">
                    <span className="grow">
                      <span className="bold small">{l.service}{l.count > 1 ? ` × ${l.count}` : ''}</span>
                      <span className="tiny muted" style={{ display: 'block' }}>{longDate(l.on)}{l.setting ? ` · ${SETTING[l.setting] ?? cap(l.setting)}` : ''}</span>
                    </span>
                    <Pill tone={toneFor(l.status)}>{cap(l.status)}</Pill>
                  </div>
                )} />
              </Card>
            </Section>

            <div className="grid-2" style={{ alignItems: 'start' }}>
              <Section title="Consultations" count={d.consultations.total}>
                <Card>
                  <Rows items={d.consultations.recent} empty="No consultations yet." render={(c) => (
                    <div key={c.id} className="list-row">
                      <span className="grow">
                        <span className="bold small">{c.clientName || 'Client'}{c.practice ? ' (practice)' : ''}</span>
                        <span className="tiny muted" style={{ display: 'block' }}>{longDate(c.at)}{c.service ? ` · ${c.service}` : ''}</span>
                      </span>
                      {c.signed ? <Pill tone="ok">Signed</Pill> : c.supervision === 'REQUESTED' ? <Pill tone="warn">Waiting approval</Pill> : <Pill>Draft</Pill>}
                    </div>
                  )} />
                </Card>
              </Section>
              <Section title="Leave" action={<span className="tiny muted">{d.leave.daysOffThisYear} day{d.leave.daysOffThisYear === 1 ? '' : 's'} off this year</span>}>
                <Card>
                  <Rows items={d.leave.recent} empty="No leave asked for." render={(l) => (
                    <div key={l.id} className="list-row">
                      <span className="grow">
                        <span className="bold small"><CalendarClock size={14} aria-hidden="true" /> {longDate(l.from)}{l.to !== l.from ? ` – ${longDate(l.to)}` : ''}</span>
                        <span className="tiny muted" style={{ display: 'block' }}>{cap(l.type)}{l.reason ? ` · ${l.reason}` : ''}{l.decidedByName ? ` · ${l.decidedByName}` : ''}</span>
                      </span>
                      <Pill tone={toneFor(l.status)}>{cap(l.status)}</Pill>
                    </div>
                  )} />
                </Card>
              </Section>
            </div>

            <Section title="Portfolio" count={d.portfolio.total}>
              <Card>
                <Rows items={d.portfolio.recent} empty="Nothing in their portfolio yet." render={(i) => (
                  <div key={i.id} className="list-row">
                    <span className="grow">
                      <span className="bold small">{i.title || i.serviceName || 'Work'}</span>
                      <span className="tiny muted" style={{ display: 'block' }}>{longDate(i.at)}{i.serviceName && i.title ? ` · ${i.serviceName}` : ''}{i.category ? ` · ${cap(i.category)}` : ''}</span>
                    </span>
                    <Pill tone={i.shared ? 'ok' : 'neutral'}>{i.shared ? 'Shared' : 'Private'}</Pill>
                  </div>
                )} />
              </Card>
            </Section>

            <Section title="Change log" count={d.changes.length}>
              {d.changes.length === 0 ? <Empty title="No changes yet" /> : (
                <Card>
                  <ol className="list" aria-label="Every change to this student" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {d.changes.map((c, i) => (
                      <li key={i} className="list-row" style={{ alignItems: 'flex-start' }}>
                        <span className="grow">
                          <span className="small bold">{c.what}</span>
                          {c.note && <span className="tiny muted" style={{ display: 'block' }}>{c.note}</span>}
                        </span>
                        <span className="tiny muted" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {dateTime(c.at)}{c.byName && <span style={{ display: 'block' }}>{c.byName}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Card>
              )}
            </Section>
          </div>
        </>
      )}
    </Load>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 12, justifyContent: 'space-between' }}>
      <dt className="small muted">{label}</dt>
      <dd className="small" style={{ margin: 0, textAlign: 'right' }}>{children}</dd>
    </div>
  );
}

export type { EnrolmentStatus };
export { STATUS_TONE };
