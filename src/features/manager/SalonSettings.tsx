import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { longDate, time12 } from '@/lib/format';
import { Card, ErrorState, PageHeader, Section, Spinner, Switch, useToast } from '@/components/ui';
import { useSalonChoice, zoneTime, type Schedule, type ScheduleDay } from './shared';

const NAMES: Record<string, string> = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };

// Booking slots are every 30 minutes, so hours are on :00 or :30.
const SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

interface Day { day: string; closed: boolean; open: string; close: string }
interface Form { days: Day[]; chairs: number; cancelWindowHours: number; studentDailyLimit: number }

function toForm(s: Schedule): Form {
  return {
    days: (s.hours ?? []).map((d: ScheduleDay) => ({ day: d.day, closed: d.closed, open: d.open ?? '09:00', close: d.close ?? '19:00' })),
    chairs: s.chairs ?? 6,
    cancelWindowHours: s.cancelWindowHours ?? 24,
    studentDailyLimit: s.studentDailyLimit ?? 3,
  };
}

/** Manager (own salon) or admin (any salon): weekly hours, chairs, cancellation window and the student daily limit. */
export default function SalonSettings() {
  const { user } = useAuth();
  const { salonId, picker, salons } = useSalonChoice(user);
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['manager', 'schedule', salonId],
    queryFn: () => api.get<Schedule>(`/catalog/salons/${salonId}/schedule`),
    enabled: salonId != null,
  });
  const [form, setForm] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (q.data) {
      setForm(toForm(q.data));
      setDirty(false);
    }
  }, [q.data]);

  const save = useMutation({
    mutationFn: (f: Form) =>
      api.put<Schedule>(`/catalog/salons/${salonId}/schedule`, {
        hours: f.days.map((d) => ({ day: d.day, closed: d.closed, open: d.open, close: d.close })),
        chairs: f.chairs,
        studentDailyLimit: f.studentDailyLimit,
        cancelWindowHours: f.cancelWindowHours,
      }),
    onSuccess: () => {
      toast('Saved. Booking times now follow these hours.');
      qc.invalidateQueries({ queryKey: ['manager', 'schedule', salonId] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  function change(fn: (f: Form) => Form) {
    setForm((f) => (f ? fn(f) : f));
    setDirty(true);
  }
  function setDay(i: number, patch: Partial<Day>) {
    change((f) => ({ ...f, days: f.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) }));
  }
  function submit() {
    if (!form) return;
    for (const d of form.days) {
      if (!d.closed && d.close <= d.open) {
        toast(`${NAMES[d.day] ?? d.day}: closing time must be after opening time`, true);
        return;
      }
    }
    save.mutate(form);
  }

  const name = q.data?.salonName ?? salons.find((s) => s.salonId === salonId)?.name ?? user?.salonName;
  const zone = zoneTime(q.data?.timeZone);
  const header = (
    <PageHeader eyebrow={[name, zone].filter(Boolean).join(' · ') || undefined} title="Hours & chairs"
      sub="Free booking times follow these settings." actions={picker} />
  );

  if (salonId === null) return <>{header}<ErrorState error="You are not assigned to a salon yet." /></>;
  if (salonId === undefined || q.isLoading || (!form && !q.error)) return <>{header}<Spinner /></>;
  if (q.error || !form) return <>{header}<ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /></>;

  const updated = q.data?.updatedByName
    ? `Last changed by ${q.data.updatedByName}${q.data.updatedAt ? ` on ${longDate(q.data.updatedAt)}` : ''}`
    : null;

  return (
    <>
      {header}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div>
          <Section title="Opening hours">
            <p className="small muted" style={{ marginBottom: 10 }}>Clients can only book inside these hours (salon time).</p>
            <Card className="tight">
              {form.days.map((d, i) => {
                const label = NAMES[d.day] ?? d.day;
                return (
                  <div key={d.day} className="mgr-day">
                    <span className="bold" aria-hidden="true">{label.slice(0, 3)}</span>
                    <Switch label={`Open on ${label}`} checked={!d.closed} onChange={(v) => setDay(i, { closed: !v })} />
                    {d.closed ? (
                      <span className="muted small">Closed</span>
                    ) : (
                      <div className="mgr-times">
                        <select className="select" aria-label={`${label} opens`} value={d.open} onChange={(e) => setDay(i, { open: e.target.value })}>
                          {withValue(SLOTS, d.open).map((t) => <option key={t} value={t}>{time12(t)}</option>)}
                        </select>
                        <span className="muted" aria-hidden="true">–</span>
                        <select className="select" aria-label={`${label} closes`} value={d.close} onChange={(e) => setDay(i, { close: e.target.value })}>
                          {withValue(SLOTS, d.close).map((t) => <option key={t} value={t}>{time12(t)}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </Card>
          </Section>
        </div>
        <div>
          <Section title="Chairs">
            <Stepper title="Chairs" subtitle="How many clients can be served at the same time" value={form.chairs} min={1} max={32}
              onChange={(v) => change((f) => ({ ...f, chairs: v }))} />
          </Section>
          <Section title="Cancellations">
            <Stepper title="Cancellation window (hours)"
              subtitle="A client cancelling closer to the visit than this counts as a late cancellation (0 = never)"
              value={form.cancelWindowHours} min={0} max={72} onChange={(v) => change((f) => ({ ...f, cancelWindowHours: v }))} />
          </Section>
          <Section title="Students">
            <Stepper title="Consultations per student" subtitle="New consultations a student may start each day (0 = none)"
              value={form.studentDailyLimit} min={0} max={20} onChange={(v) => change((f) => ({ ...f, studentDailyLimit: v }))} />
          </Section>
          {updated && <p className="tiny soft" style={{ marginTop: 14 }}>{updated}</p>}
        </div>
      </div>
      <div className="mgr-savebar">
        <button className="btn btn-primary" disabled={save.isPending || !dirty} onClick={submit}>
          {save.isPending ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </button>
      </div>
    </>
  );
}

/** Keeps an off-grid saved time (e.g. 09:15) selectable. */
function withValue(list: string[], v: string): string[] {
  return list.includes(v) ? list : [...list, v].sort();
}

function Stepper({ title, subtitle, value, min, max, onChange }: { title: string; subtitle: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Card>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <div className="grow" style={{ minWidth: 180 }}>
          <p className="bold">{title}</p>
          <p className="small muted">{subtitle}</p>
        </div>
        <div className="mgr-stepper" role="group" aria-label={title}>
          <button className="icon-btn" aria-label={`Fewer: ${title}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={18} /></button>
          <span className="v num" aria-live="polite">{value}</span>
          <button className="icon-btn" aria-label={`More: ${title}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
        </div>
      </div>
    </Card>
  );
}
