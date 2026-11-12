import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { Armchair, GraduationCap, Scissors } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords } from '@/lib/features';
import { time12 } from '@/lib/format';
import type { Booking } from '@/lib/types';
import { Avatar, Card, Empty, ErrorState, PageHeader, Pill, Section, Spinner, Stat } from '@/components/ui';
import { plural, salonNow, useSalonChoice, type Leave, type MentorBoard, type Schedule, type StylistLite } from './shared';

interface Chair {
  chairNumber: number;
  stylistName?: string;
  clientName?: string;
  clientEmail?: string;
  service?: string;
  isChairActive?: boolean;
  startTime?: string | null;
}

// Old demo rows the app hides from the chair board.
const DEMO_EMAILS = ['elena.vance@example.com', 'sarah.j@example.com', 'maya.patel@example.com', 'elena.rostova@example.com', 'marcus.s@example.com'];
const DEMO_NAMES = ['Elena Rostova', 'Marcus Sterling'];

/** Salon roster: live chairs, today's stylists and students with their mentors (all real salon data). */
export default function Roster() {
  const { user } = useAuth();
  const { salonId, picker } = useSalonChoice(user);
  const q = (path: string) => (salonId ? `${path}${path.includes('?') ? '&' : '?'}salonId=${salonId}` : path);
  const enabled = salonId != null;
  const w = useMentorWords(salonId ?? user?.salonId);
  const today = salonNow().ymd;
  const in45 = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const [schedule, stylistsQ, mentorsQ, bookingsQ, leaveQ, chairsQ] = useQueries({
    queries: [
      { queryKey: ['manager', 'schedule', salonId], queryFn: () => api.get<Schedule>(`/catalog/salons/${salonId}/schedule`), enabled },
      { queryKey: ['manager', 'stylists', salonId], queryFn: () => api.get<StylistLite[]>(`/catalog/stylists?salonId=${salonId}`), enabled },
      { queryKey: ['manager', 'mentors', salonId], queryFn: () => api.get<MentorBoard>(q('/leave/mentors')).catch(() => null), enabled },
      // No dates: the server uses today in the salon's own time zone.
      { queryKey: ['manager', 'roster', 'bookings', salonId], queryFn: () => api.get<Booking[]>(q('/catalog/bookings')).catch(() => [] as Booking[]), enabled },
      { queryKey: ['manager', 'leave', 'salon', salonId], queryFn: () => api.get<Leave[]>(q(`/leave/salon?from=${today}&to=${in45}`)).catch(() => [] as Leave[]), enabled },
      { queryKey: ['manager', 'chairs', salonId], queryFn: () => api.get<Chair[]>(q('/consultations/chairs')).catch(() => [] as Chair[]), enabled, refetchInterval: 60_000 },
    ],
  });

  const header = <PageHeader eyebrow={schedule.data?.salonName ?? user?.salonName ?? undefined} title="Roster" sub={`Live chairs, today's stylists and students with their ${w.mentor}s.`} actions={picker} />;

  if (salonId === null) return <>{header}<ErrorState error="Your account is not linked to a salon yet." /></>;
  if (salonId === undefined || [schedule, stylistsQ, mentorsQ, bookingsQ, leaveQ, chairsQ].some((x) => x.isLoading)) return <>{header}<Spinner /></>;
  if (schedule.error || stylistsQ.error) {
    return <>{header}<ErrorState error={errorText(schedule.error ?? stylistsQ.error)} onRetry={() => { schedule.refetch(); stylistsQ.refetch(); }} /></>;
  }

  const tz = schedule.data?.timeZone;
  const now = salonNow(tz);
  const chairsCount = schedule.data?.chairs ?? 0;
  const stations = (chairsQ.data ?? []).filter((s) => !DEMO_EMAILS.includes(s.clientEmail ?? '') && !DEMO_NAMES.includes(s.clientName ?? ''));
  const grid: Chair[] = Array.from({ length: chairsCount }, (_, i) => stations.find((s) => s.chairNumber === i + 1) ?? { chairNumber: i + 1, isChairActive: false });
  const stylists = stylistsQ.data ?? [];
  const students = mentorsQ.data?.students ?? [];
  const bookings = (bookingsQ.data ?? []).filter((b) => b.status !== 'CANCELLED');
  const offToday = new Map<number, Leave>();
  for (const l of leaveQ.data ?? []) {
    if (l.status === 'APPROVED' && l.startDate <= now.ymd && l.endDate >= now.ymd) offToday.set(l.userId, l);
  }

  const busy = grid.filter((c) => c.isChairActive).length;
  const licensed = stylists.filter((s) => s.licensed).length;
  const mentored = students.filter((s) => s.mentorUserId != null).length;

  function stylistDetail(id: number): string {
    const off = offToday.get(id);
    if (off) return `On ${(off.type ?? 'leave').toLowerCase()} leave today`;
    const day = bookings.filter((b) => b.stylistId === id).sort((a, b) => a.startTime.localeCompare(b.startTime));
    if (!day.length) return 'No bookings today';
    const next = day.find((b) => b.status !== 'COMPLETED' && b.startTime >= now.hhmm);
    return `${plural(day.length, 'booking')} today${next ? ` · next ${time12(next.startTime)} ${next.serviceName ?? ''}` : ' · no more today'}`;
  }

  return (
    <>
      {header}
      <div className="grid-4">
        <Stat label="Chairs in use" value={`${busy} of ${chairsCount}`} hint="right now" />
        <Stat label="Bookings today" value={bookings.length} hint="all stylists" />
        <Stat label="Stylists" value={stylists.length} hint={`${licensed} licensed`} />
        <Stat label="Students" value={students.length} hint={`${mentored} with a ${w.mentor}`} />
      </div>

      <Section title="Chairs now" action={<Link className="btn btn-text btn-sm" to="/app/hours">Hours & chairs</Link>}>
        {grid.length === 0 ? (
          <Empty icon={<Armchair size={40} />} title="No chairs set" message="Set the number of chairs in Hours & chairs." />
        ) : (
          <div className="mgr-chairs">
            {grid.map((c) => <ChairCard key={c.chairNumber} c={c} />)}
          </div>
        )}
      </Section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div>
          <Section title="Stylists today" count={stylists.length}>
            {stylists.length === 0 ? (
              <Empty icon={<Scissors size={40} />} title="No stylists at this salon yet" />
            ) : (
              <Card className="tight">
                <div className="list">
                  {stylists.map((s) => (
                    <div key={s.userId} className="list-row">
                      <Avatar name={s.fullName} url={s.avatarUrl} size={38} />
                      <div className="grow">
                        <p className="bold">{s.fullName}</p>
                        <p className="small muted">{stylistDetail(s.userId)}</p>
                      </div>
                      {offToday.has(s.userId) ? <Pill>Off</Pill> : <Pill tone={s.licensed ? 'ok' : 'warn'}>{s.licensed ? 'Licensed' : 'Not verified'}</Pill>}
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </Section>
        </div>
        <div>
          <Section title={`Students and ${w.mentor}s`} count={students.length} action={<Link className="btn btn-text btn-sm" to="/app/approvals#mentors">Change</Link>}>
            {students.length === 0 ? (
              <Empty icon={<GraduationCap size={40} />} title="No students at this salon yet" />
            ) : (
              <Card className="tight">
                <div className="list">
                  {students.map((s) => {
                    const mentor = s.mentorName ?? stylists.find((st) => st.userId === s.mentorUserId)?.fullName;
                    return (
                      <div key={s.userId} className="list-row">
                        <Avatar name={s.fullName} size={38} />
                        <div className="grow">
                          <p className="bold">{s.fullName}</p>
                          <p className="small muted">{s.mentorUserId == null ? `No ${w.mentor} yet` : `${w.Mentor}: ${mentor ?? 'stylist'}`}</p>
                        </div>
                        {offToday.has(s.userId) && <Pill>Off today</Pill>}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

function ChairCard({ c }: { c: Chair }) {
  const active = !!c.isChairActive;
  const started = active && c.startTime ? new Date(c.startTime) : null;
  const mins = started && !Number.isNaN(started.getTime()) ? Math.floor((Date.now() - started.getTime()) / 60000) : null;
  return (
    <Card className={`mgr-chair ${active ? 'busy' : ''}`}>
      <div className="row between">
        <span className="no">Chair {c.chairNumber}</span>
        <Pill tone={active ? 'warn' : 'ok'}>{active ? 'In use' : 'Free'}</Pill>
      </div>
      <div style={{ marginTop: 10 }}>
        {active ? (
          <>
            <p className="bold ellipsis">{c.clientName}</p>
            <p className="tiny muted">{c.stylistName} · {c.service}</p>
            {mins != null && mins >= 0 && <p className="tiny bold" style={{ color: 'var(--ok-text)', marginTop: 2 }}>{mins} min in chair</p>}
          </>
        ) : (
          <p className="small muted">Ready for the next guest</p>
        )}
      </div>
    </Card>
  );
}
