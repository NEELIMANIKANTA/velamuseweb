// School Director dashboard: student progress, practical service totals, work waiting and instructor activity.
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardCheck, GraduationCap, ListChecks, Scissors, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { longDate } from '@/lib/format';
import { useSchoolChoice } from './shared';
import { api } from '@/lib/api';
import { Avatar, Card, Empty, Load, PageHeader, Pill, Section, Stat } from '@/components/ui';
import { GoalBar, type TrackerRow } from '../staff/tracking';
import { monthDay } from '../staff/shared';

interface Dashboard {
  today: string;
  work: {
    students: number;
    classes: number;
    assigned: number;
    completed: number;
    overdue: number;
    practiceToGrade: number;
    approvalsWaiting: number;
    servicesToConfirm: number;
    averageGoalPercent: number | null;
  };
  services: {
    today: number;
    week: number;
    month: number;
    total: number;
    realClient: number;
    byService: { name: string; goal: number | null; total: number; studentsAtGoal: number | null }[];
  };
  attention: { userId: number; fullName: string; classes: string[]; overdue: number; goalPercent: number | null }[];
  students: TrackerRow[];
  instructors: {
    userId: number;
    fullName: string;
    role: string;
    lessonsCreated: number;
    assigned: number;
    graded: number;
    approvals: number;
    servicesRecorded: number;
    total: number;
    lastActive: string | null;
  }[];
  activityDays: number;
  enrolment: {
    newThisMonth: number;
    waitingApproval: number;
    finishingSoon: number;
    finishingSoonList: { userId: number; fullName: string; projected: string | null; percent: number }[];
    completedThisYear: number;
    finishWord: string;
  };
}

export default function SchoolDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { admin, salonId, picker } = useSchoolChoice(user);
  const q = useQuery({
    queryKey: ['manager', 'school-dashboard', salonId ?? 'mine'],
    queryFn: () => api.get<Dashboard>(`/academy/school-dashboard${admin && salonId != null ? `?salonId=${salonId}` : ''}`),
    enabled: !admin || salonId != null,
  });
  const month = new Date().toISOString().slice(0, 7);
  return (
    <>
      <PageHeader eyebrow="School" title="School dashboard"
        sub="Student progress, practical services, work waiting and what each instructor did."
        actions={<div className="row wrap" style={{ gap: 8 }}>
          {picker}
          <Link to="/app/tracker" className="btn btn-ghost"><ListChecks size={18} /> Student tracker</Link>
        </div>} />
      <Load q={q}>
        {(d) => (
          <div className="stack-lg">
            <Section title="Students" action={<Link className="small" to="/app/students"><Users size={14} aria-hidden="true" /> All students</Link>}>
              <div className="grid-4">
                <Stat label="New this month" value={d.enrolment.newThisMonth} hint="Start date this month" onClick={() => navigate(`/app/students?month=${month}`)} />
                <Stat label="Waiting approval" value={d.enrolment.waitingApproval} hint="Signed up with your link" onClick={() => navigate('/app/students?tab=waiting')} />
                <Stat label="Finishing soon" value={d.enrolment.finishingSoon} hint="Hours done, or due within 30 days" />
                <Stat label={`${d.enrolment.finishWord} this year`} value={d.enrolment.completedThisYear} onClick={() => navigate('/app/students?tab=past')} />
              </div>
              {d.enrolment.finishingSoonList.length > 0 && (
                <Card style={{ marginTop: 14 }}>
                  <p className="small bold" style={{ marginBottom: 8 }}>Finishing soon</p>
                  <div className="list">
                    {d.enrolment.finishingSoonList.map((s) => (
                      <Link key={s.userId} to={`/app/students/${s.userId}`} className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                        <Avatar name={s.fullName} size={32} />
                        <span className="grow bold small">{s.fullName}</span>
                        <span className="tiny muted">{s.projected ? `About ${longDate(s.projected)}` : 'Hours done'} · {s.percent}%</span>
                      </Link>
                    ))}
                  </div>
                </Card>
              )}
            </Section>

            <Section title="Waiting on the team">
              <div className="grid-4">
                <Stat label="Overdue assignments" value={d.work.overdue} hint={`${d.work.completed} of ${d.work.assigned} done`} onClick={() => navigate('/app/tracker')} />
                <Stat label="Practice to grade" value={d.work.practiceToGrade} hint="Videos and photos" onClick={() => navigate('/app/academy')} />
                <Stat label="Consultations to approve" value={d.work.approvalsWaiting} hint="Before the client sees them" onClick={() => navigate('/app/approvals')} />
                <Stat label="Services to confirm" value={d.work.servicesToConfirm} hint="Added by students" onClick={() => navigate('/app/tracker')} />
              </div>
            </Section>

            <Section title="Practical services">
              <div className="grid-4">
                <Stat label="This week" value={d.services.week} hint={`${d.services.today} today`} />
                <Stat label="This month" value={d.services.month} />
                <Stat label="All time" value={d.services.total} hint={`${d.services.realClient} with real clients`} />
                <Stat label="Goals reached" value={d.work.averageGoalPercent == null ? '–' : `${d.work.averageGoalPercent}%`}
                  hint={d.work.averageGoalPercent == null ? 'Set goals in Academy' : `average of ${d.work.students} students`} />
              </div>
              <div className="table-wrap" style={{ marginTop: 14 }}>
                <table className="table">
                  <thead>
                    <tr><th>Service</th><th className="num">Done</th><th className="num">Goal per student</th><th className="num">Students at goal</th></tr>
                  </thead>
                  <tbody>
                    {d.services.byService.map((s) => (
                      <tr key={s.name}>
                        <td className="bold">{s.name}</td>
                        <td className="num">{s.total}</td>
                        <td className="num">{s.goal ?? '–'}</td>
                        <td className="num">{s.studentsAtGoal == null ? '–' : `${s.studentsAtGoal} of ${d.work.students}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Needs attention" count={d.attention.length}>
              {d.attention.length === 0 ? (
                <Empty icon={<GraduationCap size={40} />} title="Everyone is on track" message="Students with overdue work or under 25% of their goals appear here." />
              ) : (
                <Card>
                  <div className="list">
                    {d.attention.map((a) => (
                      <Link key={a.userId} to={`/app/tracker/${a.userId}`} className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                        <Avatar name={a.fullName} size={36} />
                        <div className="grow" style={{ minWidth: 0 }}>
                          <p className="bold small">{a.fullName}</p>
                          {a.classes.length > 0 && <p className="tiny muted">{a.classes.join(', ')}</p>}
                        </div>
                        {a.overdue > 0 && <Pill tone="danger"><AlertTriangle size={12} aria-hidden="true" /> {a.overdue} overdue</Pill>}
                        <div style={{ width: 130 }}><GoalBar value={a.goalPercent} /></div>
                      </Link>
                    ))}
                  </div>
                </Card>
              )}
            </Section>

            <Section title={`Instructor activity (last ${d.activityDays} days)`} count={d.instructors.length}>
              {d.instructors.length === 0 ? (
                <Empty icon={<ClipboardCheck size={40} />} title="No instructors yet" message="Instructors and stylists of your school appear here." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th className="num">Lessons made</th>
                        <th className="num">Assigned</th>
                        <th className="num">Graded</th>
                        <th className="num">Approvals</th>
                        <th className="num">Services recorded</th>
                        <th>Last active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.instructors.map((i) => (
                        <tr key={i.userId}>
                          <td>
                            <span className="bold small" style={{ display: 'block' }}>{i.fullName}</span>
                            <span className="tiny muted">{i.role}</span>
                          </td>
                          <td className="num">{i.lessonsCreated}</td>
                          <td className="num">{i.assigned}</td>
                          <td className="num">{i.graded}</td>
                          <td className="num">{i.approvals}</td>
                          <td className="num">{i.servicesRecorded}</td>
                          <td className="tiny muted">{i.lastActive ? monthDay(i.lastActive) : 'No activity'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section title="Students" count={d.students.length}>
              {d.students.length === 0 ? (
                <Empty icon={<Scissors size={40} />} title="No students yet" message="Students of your school appear here." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Student</th><th className="num">Done</th><th className="num">Overdue</th><th className="num">Graded</th><th className="num">Services</th><th>Goals</th></tr>
                    </thead>
                    <tbody>
                      {d.students.map((s) => (
                        <tr key={s.userId} className="clickable" onClick={() => navigate(`/app/tracker/${s.userId}`)}>
                          <td>
                            <Link to={`/app/tracker/${s.userId}`} className="bold small" style={{ color: 'inherit' }} onClick={(e) => e.stopPropagation()}>{s.fullName}</Link>
                            {s.classes.length > 0 && <span className="tiny muted" style={{ display: 'block' }}>{s.classes.join(', ')}</span>}
                          </td>
                          <td className="num">{s.completed} of {s.assigned}</td>
                          <td className="num">{s.overdue > 0 ? <Pill tone="danger">{s.overdue}</Pill> : 0}</td>
                          <td className="num">{s.graded}</td>
                          <td className="num">{s.services}</td>
                          <td style={{ minWidth: 130 }}><GoalBar value={s.goalPercent} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </div>
        )}
      </Load>
    </>
  );
}
