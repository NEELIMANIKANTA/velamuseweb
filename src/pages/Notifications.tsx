import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Bell, CalendarCheck, CalendarDays, CalendarPlus, Clock, HeartHandshake, LifeBuoy, Lightbulb, Plane, RotateCcw, ShieldCheck, Star, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { navFor } from '@/shell/nav';
import type { AppNotification } from '@/lib/types';
import { Empty, Load, PageHeader } from '@/components/ui';
import { useMySchools, useSwitchSchool } from '@/lib/schools';

const ICON: Record<string, typeof Bell> = {
  REMINDER: Clock, WAITLIST: CalendarCheck, REBOOK: RotateCcw, PRACTICE: Star, CONSULTATION: ShieldCheck, LEAVE: Plane, BOOKING: CalendarDays,
  CHECKIN: HeartHandshake, REFRESH: CalendarPlus, TIP: Lightbulb, HELP: LifeBuoy, TIMER: AlarmClock, OFFER: Tag,
};

/** Where a notification's link goes, for the current role (first tab that exists). */
const TARGETS: Record<string, string[]> = {
  bookings: ['bookings', 'calendar', 'today'],
  // offers from a business (marketing): clients open the booking screen
  book: ['book', 'home', 'bookings'],
  calendar: ['calendar', 'bookings', 'today', 'salon'],
  practice: ['practice', 'academy'],
  // students: a new lesson; instructors: practice to grade, consultations waiting for approval
  lessons: ['lessons', 'academy'],
  'practice-review': ['academy'],
  supervision: ['today', 'salon', 'consult'],
  consultations: ['consult'],
  leave: ['leave', 'approvals', 'profile'],
  // after a consultation: the check-in, "time for your refresh" and weekly tips (clients)
  checkin: ['journey'],
  journey: ['journey'],
  // the clinic floor: help requests and timers
  floor: ['floor', 'help'],
  help: ['help', 'floor'],
  timers: ['help', 'floor'],
  // school records: missed days to confirm (instructors), hours and roadmap moves (students)
  attendance: ['attendance'],
  hours: ['hours'],
  'photo-consent': ['photo-requests'],
  portfolio: ['portfolio'],
  // partner salons and student placements; students go to My hours (My placement)
  placements: ['placements', 'hours'],
  // the lesson marketplace: courses, educators, services, reviews and sales
  market: ['marketplace'],
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api.get<{ items: AppNotification[]; unread: number }>('/notifications') });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['unread'] });
  };
  const readAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: refresh });
  // People in several schools see which school each one is about; opening one from another school switches to it.
  const schools = useMySchools().data?.schools ?? [];
  const several = schools.length > 1;
  const sw = useSwitchSchool();

  async function open(n: AppNotification) {
    if (!n.read) {
      try {
        await api.post(`/notifications/${n.id}/read`);
      } catch {
        /* still navigate */
      }
      refresh();
    }
    if (several && n.salonId && n.salonId !== user?.salonId && schools.some((s) => s.salonId === n.salonId)) {
      sw.mutate(n.salonId);
      return;
    }
    // nav tabs, plus the booking screen for clients (not a tab of its own)
    const paths = [...navFor(user?.activeRole).map((x) => x.path), ...(user?.activeRole === 'ROLE_CLIENT' ? ['book'] : [])];
    const target = (TARGETS[n.link ?? ''] ?? []).find((p) => paths.includes(p));
    if (target) navigate(`/app/${target}`);
  }

  const hasUnread = (q.data?.items ?? []).some((n) => !n.read);
  return (
    <>
      <PageHeader title="Notifications" sub="Booking changes, reminders, waitlist openings, grades and approvals."
        actions={hasUnread && <button className="btn btn-ghost btn-sm" onClick={() => readAll.mutate()}>Mark all read</button>} />
      <Load q={q}>
        {(d) =>
          d.items.length === 0 ? (
            <Empty icon={<Bell size={40} />} title="No notifications yet" message="Booking changes and reminders show up here." />
          ) : (
            <div className="stack" style={{ maxWidth: 760 }}>
              {d.items.map((n) => {
                const Icon = ICON[n.kind] ?? CalendarDays;
                return (
                  <button key={n.id} className="card link" onClick={() => open(n)}
                    style={{ textAlign: 'left', display: 'flex', gap: 14, alignItems: 'flex-start', background: n.read ? 'var(--card)' : 'var(--warm)' }}
                    aria-label={`${n.read ? '' : 'Unread. '}${n.title}. ${n.body}`}>
                    <span className="avatar"><Icon size={19} /></span>
                    <span className="grow">
                      <span className="row between">
                        <span style={{ fontWeight: n.read ? 700 : 800 }}>{n.title}</span>
                        {!n.read && <span style={{ width: 9, height: 9, borderRadius: 5, background: 'var(--champagne)' }} />}
                      </span>
                      <span className="small muted" style={{ display: 'block', marginTop: 3 }}>{n.body}</span>
                      <span className="tiny soft" style={{ display: 'block', marginTop: 6 }}>
                        {ago(n.createdAt)}
                        {several && n.salonName && <> · <span className="bold">{n.salonName}</span></>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )
        }
      </Load>
    </>
  );
}
