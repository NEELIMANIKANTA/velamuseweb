// Stylist: Today (license, start a consultation, supervision, grading, today's appointments, shortcuts).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccess } from '@/lib/access';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, CalendarDays, ChevronRight, GraduationCap, Info, Armchair, PlayCircle, Plane, Scissors, School } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords } from '@/lib/features';
import { minutesLabel, time12 } from '@/lib/format';
import type { Booking } from '@/lib/types';
import { Empty, Load, PageHeader, Pill, Section, useToast } from '@/components/ui';
import { PlanBanner } from '@/features/billing/shared';
import { isLicensedStylist, plural, type Leave, type Practice } from './shared';

function todayLabel(): string {
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function LicensePill({ status }: { status?: string }) {
  const s = status ?? 'NONE';
  const tone = s === 'VERIFIED' ? 'ok' : s === 'EXPIRED' ? 'danger' : 'warn';
  const Icon = s === 'VERIFIED' ? BadgeCheck : Info;
  const text = s === 'VERIFIED' ? 'License verified' : s === 'PENDING' ? 'License pending' : s === 'EXPIRED' ? 'License expired' : 'No license';
  return (
    <Pill tone={tone}>
      <Icon size={14} aria-hidden="true" /> {text}
    </Pill>
  );
}

function Tile({ to, icon: Icon, title, subtitle, badge }: { to: string; icon: LucideIcon; title: string; subtitle: string; badge?: number }) {
  return (
    <Link to={to} className="card link staff-tile" style={{ color: 'inherit', textDecoration: 'none' }}>
      <span className="ic"><Icon size={20} aria-hidden="true" /></span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="bold" style={{ display: 'block' }}>{title}</span>
        <span className="small muted">{subtitle}</span>
      </span>
      {badge ? <span className="staff-badge" aria-label={`${badge} waiting`}>{badge}</span> : null}
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

export function StylistToday() {
  const { user } = useAuth();
  const mw = useMentorWords(user?.salonId);
  const qc = useQueryClient();
  const toast = useToast();
  const licensed = isLicensedStylist(user);

  // No dates: the server uses today in the salon's own time zone.
  const appts = useQuery({
    queryKey: ['staff', 'today', 'bookings'],
    queryFn: () => api.get<Booking[]>('/catalog/bookings?mine=true').then((l) => l.filter((b) => b.status !== 'CANCELLED')),
  });
  const toGrade = useQuery({
    queryKey: ['staff', 'to-grade'],
    queryFn: () => api.get<Practice[]>('/academy/practice/to-grade'),
    enabled: licensed,
  });
  const mayApprove = useAccess().can('CONSULT_APPROVE');
  const supervision = useQuery({
    queryKey: ['staff', 'today', 'supervision'],
    queryFn: () => api.get<unknown[]>('/consultations/supervision/pending'),
    enabled: licensed && mayApprove,
  });
  const leave = useQuery({
    queryKey: ['staff', 'leave', 'to-review'],
    queryFn: () => api.get<Leave[]>('/leave/to-review'),
  });

  const setStatus = useMutation({
    mutationFn: ({ b, status }: { b: Booking; status: string }) => api.post(`/catalog/bookings/${b.bookingId}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff', 'today'] });
      qc.invalidateQueries({ queryKey: ['staff', 'bookings'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (!user) return null;
  const grade = toGrade.data?.length ?? 0;
  const pending = supervision.data?.length ?? 0;
  const leaveCount = leave.data?.length ?? 0;

  return (
    <>
      <PageHeader eyebrow={todayLabel()} title="Today" actions={<LicensePill status={user.licenseStatus} />} />
      <PlanBanner />
      <div className="stack-lg">
        <Link to="/app/consult/new" className="hero staff-hero" style={{ color: 'inherit' }}>
          <span className="grow">
            <h2 style={{ fontSize: 23 }}>Start a consultation</h2>
            <span className="muted" style={{ display: 'block', marginTop: 4 }}>Walk-in or booked client</span>
          </span>
          <span className="go" aria-hidden="true"><ArrowRight size={22} /></span>
        </Link>

        {licensed && (pending > 0 || grade > 0) && (
          <div className="grid-2">
            {pending > 0 && (
              <Tile to="/app/consult" icon={School} title={`${plural(pending, 'student consultation')} waiting for you`} subtitle="Review and approve before the client sees it" />
            )}
            {grade > 0 && (
              <Tile to="/app/academy" icon={PlayCircle} title={`${plural(grade, 'practice piece')} to grade`} subtitle="Students are waiting for your feedback" />
            )}
          </div>
        )}

        <Section title="Appointments" count={appts.isLoading ? undefined : appts.data?.length}>
          <Load q={appts}>
            {(rows) =>
              rows.length === 0 ? (
                <Empty icon={<Armchair size={40} />} title="No appointments booked today" message="Walk-ins can start a consultation any time." />
              ) : (
                <div className="card">
                  <div className="list">
                    {rows.map((b) => (
                      <div key={b.bookingId} className="list-row">
                        <span className="staff-time">{time12(b.startTime)}</span>
                        <div className="staff-row-main">
                          <p className="bold ellipsis">{b.clientName}</p>
                          <p className="small muted">{b.serviceName} · {minutesLabel(b.durationMinutes)}</p>
                        </div>
                        {b.status === 'CONFIRMED' ? (
                          <button className="btn btn-ghost btn-sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ b, status: 'IN_PROGRESS' })}>Start</button>
                        ) : b.status === 'IN_PROGRESS' ? (
                          <button className="btn btn-primary btn-sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ b, status: 'COMPLETED' })}>Done</button>
                        ) : (
                          <Pill tone="ok">Completed</Pill>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            }
          </Load>
        </Section>

        <Section title="More">
          <div className="grid-2">
            <Tile to="/app/calendar" icon={CalendarDays} title="My calendar" subtitle="Next two weeks" />
            <Tile to="/app/services" icon={Scissors} title="My services" subtitle="Prices and times" />
            <Tile to="/app/leave" icon={Plane} title="My leave" subtitle="Ask for time off" />
            <Tile to="/app/leave?tab=students" icon={GraduationCap} title="Student leave" subtitle={mw.school ? 'Your students' : 'Students you mentor'} badge={leaveCount} />
          </div>
        </Section>
      </div>
    </>
  );
}
