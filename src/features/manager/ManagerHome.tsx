import { useState, type ReactNode } from 'react';
import { useAccess, type Permission } from '@/lib/access';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import {
  Armchair, BadgeCheck, BarChart3, ChevronRight, Clock, Eye, GraduationCap, Package, Plane, PlayCircle, Scissors, Sparkles, UserCog, Users, UsersRound, KeyRound, School, ListChecks } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords, useStudentFeatures } from '@/lib/features';
import { longDate } from '@/lib/format';
import type { Booking, User } from '@/lib/types';
import { Card, Confirm, PageHeader, Section, Spinner, Stat, useToast } from '@/components/ui';
import { plural, SupervisionQueue, zoneTime, type Leave, type SupervisionItem, type UserPage } from './shared';

interface Analytics {
  salonName?: string;
  timeZone?: string;
  totals?: { consultations?: number; signRate?: number | null; avgClarity?: number | null };
}

const TILES: { to: string; icon: LucideIcon; title: string; subtitle: string; perm?: Permission[]; students?: boolean }[] = [
  { to: '/app/hours', icon: Clock, title: 'Hours & chairs', subtitle: 'Opening times, chairs, students', perm: ['SALON_SETTINGS'] },
  { to: '/app/approvals', icon: Plane, title: 'Leave requests', subtitle: 'Stylists and students', perm: ['LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS'] },
  { to: '/app/approvals#mentors', icon: UserCog, title: 'Student mentors', subtitle: 'Who guides each student', perm: ['MENTORS_ASSIGN'], students: true },
  { to: '/app/team', icon: Users, title: 'Team', subtitle: 'Staff, students, clients' },
  { to: '/app/services', icon: Scissors, title: 'Services', subtitle: 'Menu and prices' },
  { to: '/app/product-lines', icon: Package, title: 'Product lines', subtitle: 'Brands the AI suggests' },
  { to: '/app/roster', icon: Armchair, title: 'Roster', subtitle: 'Chairs, stylists, students' },
  { to: '/app/academy', icon: GraduationCap, title: 'Academy', subtitle: 'Lessons and grading', students: true },
  { to: '/app/school', icon: School, title: 'School dashboard', subtitle: 'Progress, services, instructors', perm: ['ANALYTICS_VIEW'], students: true },
  { to: '/app/tracker', icon: ListChecks, title: 'Student tracker', subtitle: 'Assignments and services', students: true },
  { to: '/app/analytics', icon: BarChart3, title: 'Analytics', subtitle: 'Trends and risks', perm: ['ANALYTICS_VIEW'] },
  { to: '/app/roles', icon: KeyRound, title: 'Roles', subtitle: 'School Director, Instructor and more', perm: ['ROLES_MANAGE'] },
  { to: '/app/consult', icon: Sparkles, title: 'Consultations', subtitle: 'Start or review' },
  { to: '/app/client-view', icon: Eye, title: 'Client view', subtitle: 'See what clients see' },
];

/** Manager's "Your salon": this week's numbers, what needs a decision, and every area to manage. */
export default function ManagerHome() {
  const { user } = useAuth();
  const mw = useMentorWords(user?.salonId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [verifying, setVerifying] = useState<User | null>(null);
  const access = useAccess();
  const hasStudents = useStudentFeatures(user?.salonId);

  // Each source fails on its own (e.g. no academy access) without breaking the page, like the app.
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [stats, bookings, grade, stylists, supervision, leave] = useQueries({
    queries: [
      { queryKey: ['manager', 'home', 'analytics'], queryFn: () => safe(api.get<Analytics>('/analytics/salon?days=7'), null) },
      { queryKey: ['manager', 'home', 'bookings'], queryFn: () => safe(api.get<Booking[]>('/catalog/bookings'), []) },
      { queryKey: ['manager', 'home', 'grade'], queryFn: () => safe(api.get<unknown[]>('/academy/practice/to-grade'), []) },
      { queryKey: ['manager', 'home', 'stylists'], queryFn: () => safe(api.get<UserPage>('/users?page=0&size=200&role=ROLE_STYLIST').then((p) => p.users), [] as User[]) },
      { queryKey: ['manager', 'supervision'], queryFn: () => api.get<SupervisionItem[]>('/consultations/supervision/pending'), retry: false },
      { queryKey: ['manager', 'leave', 'review'], queryFn: () => safe(api.get<Leave[]>('/leave/to-review'), []) },
    ],
  });

  const verify = useMutation({
    mutationFn: (u: User) => api.post<User>(`/users/${u.userId}/license/verify`),
    onSuccess: (_, u) => {
      toast(`${u.fullName} can now take clients and supervise students`);
      setVerifying(null);
      qc.invalidateQueries({ queryKey: ['manager'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (!user) return null;
  const loading = [stats, bookings, grade, stylists, leave].some((q) => q.isLoading);
  const totals = stats.data?.totals ?? {};
  const zone = zoneTime(stats.data?.timeZone);
  const bookingsToday = (bookings.data ?? []).filter((b) => b.status !== 'CANCELLED').length;
  const toGrade = grade.data?.length ?? 0;
  const pendingLicenses = (stylists.data ?? []).filter(
    (u) => u.licenseStatus === 'PENDING' && (user.salonId == null || u.salonId === user.salonId),
  );
  const supervisionWaiting = supervision.data?.length ?? 0;
  const leaveWaiting = leave.data?.length ?? 0;

  const needs: ReactNode[] = [
    ...pendingLicenses.map((u) => (
      <NeedRow key={`lic-${u.userId}`} icon={<BadgeCheck size={20} style={{ color: 'var(--warn)' }} />}
        title={`Verify ${u.fullName}'s license`} subtitle={[u.licenseNumber, u.licenseState].filter(Boolean).join(' · ')}
        action={<button className="btn btn-text btn-sm" onClick={() => setVerifying(u)}>Review</button>} />
    )),
    toGrade > 0 && (
      <NeedRow key="grade" to="/app/academy" icon={<PlayCircle size={20} style={{ color: 'var(--bronze)' }} />}
        title={`${plural(toGrade, 'practice piece')} to grade`} />
    ),
    leaveWaiting > 0 && (
      <NeedRow key="leave" to="/app/approvals" icon={<Plane size={20} style={{ color: 'var(--bronze)' }} />}
        title={`${plural(leaveWaiting, 'leave request')} to decide`} />
    ),
    supervisionWaiting > 0 && (
      <NeedRow key="sup" icon={<UsersRound size={20} style={{ color: 'var(--bronze)' }} />}
        title={`${plural(supervisionWaiting, 'student consultation')} waiting for approval`} subtitle="Shown below" />
    ),
  ].filter(Boolean);

  return (
    <>
      <PageHeader eyebrow={[user.salonName ?? stats.data?.salonName ?? 'Your salon', zone].filter(Boolean).join(' · ')} title="Your salon" />
      {loading ? (
        <Spinner />
      ) : (
        <div className="stack-lg">
          <div className="grid-4">
            <Stat label="Consultations" value={totals.consultations ?? 0} hint="last 7 days" />
            <Stat label="Signed" value={`${Math.round(totals.signRate ?? 0)}%`} hint="last 7 days" />
            <Stat label="Bookings today" value={bookingsToday} hint="tap to open" onClick={() => navigate('/app/bookings')} />
            <Stat label="Avg clarity" value={Math.round(totals.avgClarity ?? 0)} hint="out of 100" />
          </div>
          {needs.length > 0 && (
            <div>
              <Section title="Needs you">
                <Card className="tight"><div className="list">{needs}</div></Card>
              </Section>
            </div>
          )}
          <SupervisionQueue />
          <div>
            <Section title="Manage">
              <nav className="mgr-tiles" aria-label="Manage your salon">
                {TILES.filter((t) => (!t.perm || access.canAny(t.perm)) && (hasStudents || !t.students)).map((t) => (
                  <Link key={t.to} to={t.to} className="mgr-tile">
                    <span className="ic" aria-hidden="true"><t.icon size={20} /></span>
                    <span className="grow">
                      <span className="t" style={{ display: 'block' }}>{t.title === 'Student mentors' ? `Student ${mw.mentor}s` : t.title}</span>
                      <span className="s">{t.subtitle}</span>
                    </span>
                  </Link>
                ))}
              </nav>
            </Section>
          </div>
        </div>
      )}
      <Confirm open={!!verifying} onClose={() => setVerifying(null)} title={`Verify ${verifying?.fullName ?? ''}?`} confirm="Verify"
        busy={verify.isPending} onConfirm={() => verifying && verify.mutate(verifying)}
        message={verifying && (
          <>
            <p>
              License {verifying.licenseNumber ?? ''} ({verifying.licenseState ?? ''})
              {verifying.licenseExpiry ? `, expires ${longDate(verifying.licenseExpiry)}` : ''}.
            </p>
            <p style={{ marginTop: 10 }}>Only verify after checking the license with the state board.</p>
          </>
        )} />
    </>
  );
}

function NeedRow({ icon, title, subtitle, action, to }: { icon: ReactNode; title: string; subtitle?: string; action?: ReactNode; to?: string }) {
  const body = (
    <>
      <span aria-hidden="true" style={{ display: 'grid' }}>{icon}</span>
      <div className="grow">
        <p className="bold small">{title}</p>
        {subtitle && <p className="tiny muted">{subtitle}</p>}
      </div>
      {action}
      {to && <ChevronRight size={18} aria-hidden="true" />}
    </>
  );
  return to ? (
    <Link to={to} className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>{body}</Link>
  ) : (
    <div className="list-row">{body}</div>
  );
}
