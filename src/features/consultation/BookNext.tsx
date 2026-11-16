// "Book the next visit": shown when a consultation's service is completed (step 10). The service, stylist and date
// come from the consultation's upkeep plan (worked out by the server), and the client is booked by their email.
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarCheck, CheckCircle2, Info } from 'lucide-react';
import { api, ApiError, errorText } from '@/lib/api';
import { addDays, minutesLabel, shortDate, time12, today, usd, ymd, zoneLabel } from '@/lib/format';
import type { Booking, Service } from '@/lib/types';
import { Banner, Field, Modal, Spinner, useToast } from '@/components/ui';
import { consultApi } from './data';

interface Availability {
  date: string;
  timeZone?: string;
  closed?: boolean;
  slots: { time: string; available: boolean }[];
}

/** Six weeks out when the plan gives no upkeep time; never a day in the past. */
function startDate(suggested: string | null | undefined): string {
  const t = ymd(today());
  if (!suggested) return ymd(addDays(today(), 42));
  return suggested < t ? t : suggested;
}

export function BookNextModal({ consultationId, salonId, fallbackServiceId, client, onDone }: {
  consultationId: string;
  salonId: number | null;
  fallbackServiceId: number | null;
  client: { email: string; name: string; phone: string };
  onDone: () => void;
}) {
  const toast = useToast();
  const plan = useQuery({ queryKey: ['consult', 'next-visit', consultationId], queryFn: () => consultApi.nextVisit(consultationId) });
  const services = useQuery({
    queryKey: ['consult', 'book-next-services', salonId],
    queryFn: () => api.get<Service[]>(`/catalog/services${salonId ? `?salonId=${salonId}` : ''}`).then((l) => l.filter((s) => s.active)),
  });
  const p = plan.data;
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [date, setDate] = useState<string>('');
  const [time, setTime] = useState<string | null>(null);
  const [done, setDone] = useState<Booking | null>(null);

  // Prefill once the plan arrives.
  useEffect(() => {
    if (!p) return;
    setServiceId((cur) => cur ?? p.serviceId ?? fallbackServiceId);
    setDate((cur) => cur || startDate(p.suggestedDate));
  }, [p, fallbackServiceId]);

  const service = services.data?.find((s) => s.id === serviceId) ?? null;
  const stylistId = service?.stylistId ?? p?.stylistId ?? null;
  const stylistName = service?.stylistId != null ? service.stylistName : p?.stylistName;
  const effSalon = service?.salonId ?? p?.salonId ?? salonId;

  const slots = useQuery({
    queryKey: ['consult', 'book-next-slots', serviceId, date, stylistId, effSalon],
    queryFn: () => {
      const q = [`date=${date}`];
      if (stylistId != null) q.push(`stylistId=${stylistId}`);
      if (effSalon != null) q.push(`salonId=${effSalon}`);
      return api.get<Availability>(`/catalog/services/${serviceId}/availability?${q.join('&')}`);
    },
    enabled: serviceId != null && !!date,
  });
  useEffect(() => setTime(null), [serviceId, date]);

  const book = useMutation({
    mutationFn: () => api.post<Booking>('/catalog/bookings', {
      serviceId, date, startTime: time, stylistId, salonId: effSalon, consultationId,
      clientEmail: client.email.trim() || null,
      clientName: client.name.trim() || p?.clientName || null,
      clientPhone: client.phone.trim() || null,
    }),
    onSuccess: (b) => {
      setDone(b);
      toast(`Next visit booked for ${shortDate(b.bookingDate)} at ${time12(b.startTime)}`);
    },
    onError: (e) => {
      toast(errorText(e), true);
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) slots.refetch();
    },
  });

  const free = useMemo(() => (slots.data?.slots ?? []).filter((s) => s.available), [slots.data]);
  const booked = done ? { date: done.bookingDate, startTime: done.startTime, stylistName: done.stylistName } : p?.booking;

  if (booked) {
    return (
      <Modal open onClose={onDone} title="Next visit booked" actions={<button className="btn btn-primary" onClick={onDone}>Done</button>}>
        <div className="stack center" style={{ textAlign: 'center' }} id="next-visit-booked">
          <CheckCircle2 size={40} color="var(--ok)" aria-hidden="true" />
          <p className="bold">Next visit booked: {shortDate(booked.date)} at {time12(booked.startTime)}</p>
          {booked.stylistName && <p className="muted">with {booked.stylistName}</p>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      wide
      onClose={onDone}
      title="Book the next visit"
      actions={
        <>
          <span className="grow small muted" style={{ textAlign: 'left' }}>
            {time ? `${shortDate(date)} · ${time12(time)}` : 'Pick a time'}
            {service ? ` · ${usd(service.discountPrice ?? service.price)}` : ''}
          </span>
          <button className="btn btn-ghost" onClick={onDone}>Not now</button>
          <button className="btn btn-primary" disabled={!time || book.isPending} onClick={() => book.mutate()}>
            <CalendarCheck size={16} aria-hidden="true" /> {book.isPending ? 'Booking…' : 'Book'}
          </button>
        </>
      }
    >
      {plan.isLoading ? <Spinner /> : (
        <div className="stack" id="book-next">
          {plan.error != null && <Banner tone="danger">{errorText(plan.error)}</Banner>}
          <p className="small muted">
            For {p?.clientName || client.name || 'the client'}.
            {p?.weeks ? ` Suggested from the upkeep plan: every ${p.weeks} weeks.` : ''}
          </p>
          {p && !p.clientHasAccount && (
            <Banner tone="info">
              <Info size={16} aria-hidden="true" />
              <span className="small">This client has no Vela Muse account, so the visit is saved as a walk-in and no reminders are sent.</span>
            </Banner>
          )}
          <Field label="Service" htmlFor="bn-service">
            {services.isLoading ? <Spinner /> : (
              <select id="bn-service" className="select" value={serviceId ?? ''} onChange={(e) => setServiceId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Choose a service</option>
                {(services.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} · {minutesLabel(s.durationMinutes)} · {usd(s.discountPrice ?? s.price)}</option>
                ))}
              </select>
            )}
          </Field>
          <div className="grid-2">
            <div className="field">
              <span className="label">Stylist</span>
              <p className="bold small">{stylistName || 'Any stylist'}</p>
            </div>
            <Field label="Date" htmlFor="bn-date">
              <input id="bn-date" className="input" type="date" min={ymd(today())} value={date} onChange={(e) => setDate(e.target.value || ymd(new Date()))} />
            </Field>
          </div>
          {serviceId != null && (
            <div className="field">
              <span className="label">Time ({zoneLabel(slots.data?.timeZone)})</span>
              {slots.isLoading || slots.isFetching ? <Spinner /> : slots.error ? (
                <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(slots.error)}</p>
              ) : free.length === 0 ? (
                <p className="small muted">{slots.data?.closed ? 'The salon is closed on this day. Please pick another day.' : 'No free times this day. Try another day.'}</p>
              ) : (
                <div className="chips" role="group" aria-label="Free times">
                  {free.map((s) => (
                    <button key={s.time} type="button" className="chip" aria-pressed={time === s.time} onClick={() => setTime(s.time)}>{time12(s.time)}</button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
