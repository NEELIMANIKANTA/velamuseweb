// Bookings calendar (manager: salon, stylist: own chair, admin: every salon) and the walk-in form.
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CheckCircle2, Hourglass, Plus } from 'lucide-react';
import { api, ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addDays, minutesLabel, shortDate, time12, today, usd, weekdayShort, ymd, zoneLabel } from '@/lib/format';
import type { Booking, Salon, Service, WaitlistSpot } from '@/lib/types';
import { Avatar, Banner, Card, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Stat, Spinner, toneFor, useToast } from '@/components/ui';
import { Menu, plural, todayIn } from './shared';

/** "1 no-show · 2 late cancellations" from the client's history, or null. */
export function clientHistory(b: Booking): string | null {
  const n = b.clientNoShows ?? 0;
  const l = b.clientLateCancels ?? 0;
  const parts = [n > 0 ? plural(n, 'no-show') : null, l > 0 ? plural(l, 'late cancellation') : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** The visit's start time has passed (only then can it be a no-show). */
const started = (b: Booking) => !!b.startsAt && new Date(b.startsAt).getTime() < Date.now();

function DayStrip({ days, value, onChange, todayIndex }: { days: Date[]; value: string; onChange: (d: string) => void; todayIndex?: number }) {
  return (
    <div className="scroll-x" role="group" aria-label="Day">
      {days.map((d, i) => {
        const key = ymd(d);
        return (
          <button key={key} type="button" className="day" aria-pressed={key === value} aria-label={i === todayIndex ? `Today, ${shortDate(d)}` : shortDate(d)} onClick={() => onChange(key)}>
            <span className="dow">{i === todayIndex ? 'Today' : weekdayShort(d)}</span>
            <span className="dn">{d.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function BookingsBoard({ mineOnly = false }: { mineOnly?: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const isAdmin = user?.activeRole === 'ROLE_ADMIN';
  const days = useMemo(() => Array.from({ length: 15 }, (_, i) => addDays(today(), i - 1)), []);
  const [day, setDay] = useState(ymd(today()));
  const [salonFilter, setSalonFilter] = useState<number | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [cancelling, setCancelling] = useState<Booking | null>(null);

  const salonId = isAdmin ? salonFilter ?? user?.salonId ?? null : null;
  const salons = useQuery({ queryKey: ['staff', 'salons'], queryFn: () => api.get<Salon[]>('/catalog/salons'), enabled: isAdmin });

  const qs = (extra: string[]) => {
    const q = [...extra];
    if (isAdmin && salonFilter != null) q.push(`salonId=${salonFilter}`);
    return q.length ? `?${q.join('&')}` : '';
  };
  const list = useQuery({
    queryKey: ['staff', 'bookings', day, mineOnly, salonFilter],
    queryFn: () => api.get<Booking[]>(`/catalog/bookings${qs([`from=${day}`, `to=${day}`, ...(mineOnly ? ['mine=true'] : [])])}`),
  });
  const waiting = useQuery({
    queryKey: ['staff', 'waitlist', day, salonFilter],
    queryFn: () => api.get<WaitlistSpot[]>(`/catalog/waitlist${qs([`date=${day}`])}`).catch(() => [] as WaitlistSpot[]),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['staff', 'bookings'] });
    qc.invalidateQueries({ queryKey: ['staff', 'waitlist'] });
    qc.invalidateQueries({ queryKey: ['staff', 'today'] });
  };
  const setStatus = useMutation({
    mutationFn: ({ b, status }: { b: Booking; status: string }) => api.post<Booking>(`/catalog/bookings/${b.bookingId}/status`, { status }),
    onSuccess: (_r, v) => {
      setCancelling(null);
      if (v.status === 'CANCELLED') toast('Booking cancelled');
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const [cashFor, setCashFor] = useState<Booking | null>(null);
  const [cashAmount, setCashAmount] = useState('');
  const cash = useMutation({
    mutationFn: ({ b, amount }: { b: Booking; amount: number }) => api.post<Booking>(`/catalog/bookings/${b.bookingId}/cash`, { amount }),
    onSuccess: (_r, v) => {
      setCashFor(null);
      toast(`Cash payment of ${usd(v.amount)} recorded`);
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const noShow = useMutation({
    mutationFn: ({ b, value }: { b: Booking; value: boolean }) => api.post<Booking>(`/catalog/bookings/${b.bookingId}/no-show`, { noShow: value }),
    onSuccess: (_r, v) => {
      toast(v.value ? 'Marked as a no-show' : 'No-show undone');
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });

  const items = list.data ?? [];
  const active = items.filter((b) => b.status !== 'CANCELLED');
  const revenue = active.reduce((s, b) => s + (b.price ?? 0), 0);
  const wait = waiting.data ?? [];
  const busy = setStatus.isPending || noShow.isPending;
  const canWalkIn = !isAdmin || salonId != null;
  const salonName = isAdmin
    ? salonFilter != null ? salons.data?.find((s) => s.salonId === salonFilter)?.name ?? 'Salon' : user?.salonName ?? 'All salons'
    : user?.salonName ?? 'Your salon';

  return (
    <>
      <PageHeader
        eyebrow={mineOnly ? 'My chair' : salonName}
        title={mineOnly ? 'My calendar' : 'Bookings'}
        sub={mineOnly ? 'Your appointments, day by day' : undefined}
        actions={canWalkIn ? <button className="btn btn-primary" onClick={() => setWalkIn(true)}><Plus size={18} /> Walk-in</button> : undefined}
      />
      <div className="stack-lg">
        {isAdmin && (
          <div style={{ maxWidth: 340 }}>
            <Field label="Salon" htmlFor="bk-salon">
              <select id="bk-salon" className="select" value={salonFilter ?? ''} onChange={(e) => setSalonFilter(e.target.value ? Number(e.target.value) : null)}>
                <option value="">All salons</option>
                {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
              </select>
            </Field>
          </div>
        )}
        <DayStrip days={days} value={day} onChange={setDay} todayIndex={1} />
        <div className="grid-2">
          <Stat label="Booked" value={list.isLoading ? '–' : active.length} />
          <Stat label="Expected" value={list.isLoading ? '–' : usd(revenue) || '$0'} />
        </div>
        {wait.length > 0 && (
          <Card>
            <div className="row-top">
              <Hourglass size={20} color="var(--bronze)" aria-hidden="true" />
              <div className="grow">
                <p className="bold">{plural(wait.length, 'client')} on the waitlist</p>
                <p className="small muted" style={{ marginTop: 2 }}>
                  {wait.map((w) => `${w.clientName ?? 'Client'} (${w.serviceName}${w.status === 'OFFERED' ? ', told a time opened' : ''})`).join(' · ')}
                </p>
              </div>
            </div>
          </Card>
        )}
        <Section title={shortDate(day)}>
          <Load q={list}>
            {(rows) =>
              rows.length === 0 ? (
                <Empty icon={<CalendarCheck size={40} />} title="No bookings this day" />
              ) : (
                <Card>
                  <div className="list">
                    {rows.map((b) => {
                      const history = clientHistory(b);
                      const rest = [
                        b.serviceName,
                        minutesLabel(b.durationMinutes),
                        mineOnly ? null : b.stylistName ?? 'any stylist',
                        isAdmin && salonFilter == null && b.salonName ? b.salonName : null,
                        b.notes ? `“${b.notes}”` : null,
                      ].filter(Boolean).join(' · ');
                      return (
                        <div key={b.bookingId} className="list-row">
                          <span className="staff-time">{time12(b.startTime)}</span>
                          <div className="staff-row-main">
                            <p className="bold ellipsis">{b.clientName || 'Client'}</p>
                            <p className="small muted">
                              {history && <span className="staff-history">{history}</span>}
                              {history && rest ? ' · ' : ''}
                              {rest}
                            </p>
                            <PaymentPill b={b} />
                            {b.packageName && (
                              <span style={{ display: 'inline-block', marginTop: 4, marginLeft: 4 }}>
                                <Pill tone={b.packagePurchaseId ? 'ok' : 'neutral'}>{b.packagePurchaseId ? `Prepaid · ${b.packageName}` : `${b.packageName === b.serviceName ? 'One-visit package' : `Package · ${b.packageName}`} · ${usd(b.price)}`}</Pill>
                              </span>
                            )}
                            {b.memberDiscountPercent ? (
                              <span style={{ display: 'inline-block', marginTop: 4, marginLeft: 4 }}>
                                <Pill tone="info">Member price {usd(b.price)} · {b.memberDiscountPercent}% off</Pill>
                              </span>
                            ) : null}
                          </div>
                          <StatusAction
                            b={b}
                            busy={busy}
                            onStatus={(status) => (status === 'CANCELLED' ? setCancelling(b) : setStatus.mutate({ b, status }))}
                            onNoShow={(value) => noShow.mutate({ b, value })}
                            onCash={() => { setCashFor(b); setCashAmount(String(cashDefault(b))); }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )
            }
          </Load>
        </Section>
      </div>

      <Confirm
        open={!!cancelling}
        title="Cancel this booking?"
        message={cancelling ? `${cancelling.clientName} · ${cancelling.serviceName} · ${shortDate(cancelling.bookingDate)}, ${time12(cancelling.startTime)}. The client is told, and anyone on the waitlist hears that a time opened.` : ''}
        confirm="Cancel booking"
        danger
        busy={setStatus.isPending}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && setStatus.mutate({ b: cancelling, status: 'CANCELLED' })}
      />
      <Modal
        open={!!cashFor}
        onClose={() => setCashFor(null)}
        title="Mark paid in cash"
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => setCashFor(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={cash.isPending || !(Number(cashAmount) > 0)}
              onClick={() => cashFor && cash.mutate({ b: cashFor, amount: Number(cashAmount) })}>
              {cash.isPending ? 'Saving…' : 'Record cash payment'}
            </button>
          </>
        }
      >
        {cashFor && (
          <div className="stack" style={{ gap: 12 }}>
            <p className="muted">{cashFor.clientName} · {cashFor.serviceName} · {shortDate(cashFor.bookingDate)}, {time12(cashFor.startTime)}</p>
            <Field label="Cash received ($)" htmlFor="cash-amt"
              hint={cashFor.paymentStatus === 'PAID' ? `Deposit of ${usd(cashFor.paidAmount ?? cashFor.amountDue ?? 0)} paid online. Price ${usd(cashFor.price)}.` : `Service price ${usd(cashFor.price)}.`}>
              <input id="cash-amt" className="input" type="number" min={0} step={0.01} inputMode="decimal" value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} />
            </Field>
          </div>
        )}
      </Modal>
      {walkIn && (
        <WalkInModal
          salonId={isAdmin ? salonId : user?.salonId ?? null}
          initialDate={day < ymd(today()) ? ymd(today()) : day}
          onClose={() => setWalkIn(false)}
          onBooked={() => {
            refresh();
          }}
        />
      )}
    </>
  );
}

/** Studio payment taken at booking (only when the studio asks clients to pay). */
function PaymentPill({ b }: { b: Booking }) {
  const paid = b.paidAmount ?? b.amountDue;
  if (b.paymentStatus === 'PAID' && paid) {
    const label = b.paymentMethod === 'CARD' && b.cashAmount
      ? `Paid ${usd(paid - b.cashAmount)} card + ${usd(b.cashAmount)} cash`
      : `Paid ${usd(paid)}${b.paymentMethod === 'CASH' ? ' cash' : paid < b.price ? ' deposit' : ''}`;
    return <span style={{ display: 'inline-block', marginTop: 4 }}><Pill tone="ok">{label}</Pill></span>;
  }
  if (b.paymentStatus === 'AT_STUDIO' && b.status !== 'CANCELLED') {
    return <span style={{ display: 'inline-block', marginTop: 4 }}><Pill tone="warn">Pays at the studio</Pill></span>;
  }
  if (b.paymentStatus === 'PENDING' && b.status !== 'CANCELLED') {
    return <span style={{ display: 'inline-block', marginTop: 4 }}><Pill tone="warn">Waiting for payment</Pill></span>;
  }
  if (b.paymentStatus === 'EXPIRED' && b.status === 'CANCELLED') {
    return <span style={{ display: 'inline-block', marginTop: 4 }}><Pill tone="neutral">Not paid in time</Pill></span>;
  }
  return null;
}

/** Cash still to take: the full price, less a deposit paid online. */
const cashDefault = (b: Booking) => Math.max(0, Math.round(((b.price ?? 0) - (b.paymentStatus === 'PAID' ? b.paidAmount ?? b.amountDue ?? 0 : 0)) * 100) / 100);
const canTakeCash = (b: Booking) => b.status !== 'CANCELLED' && (b.price ?? 0) > 0 && !b.packagePurchaseId && !b.cashAmount
  && (b.paymentStatus !== 'PAID' || (b.paymentMethod === 'CARD' && (b.paidAmount ?? b.amountDue ?? 0) < (b.price ?? 0)));

function StatusAction({ b, busy, onStatus, onNoShow, onCash }: { b: Booking; busy: boolean; onStatus: (s: string) => void; onNoShow: (v: boolean) => void; onCash: () => void }) {
  const cashItem = canTakeCash(b) ? [{ label: 'Mark paid in cash', onSelect: onCash }] : [];
  if (b.status === 'CONFIRMED') {
    const items = [
      { label: 'Start (in chair)', onSelect: () => onStatus('IN_PROGRESS') },
      { label: 'Mark completed', onSelect: () => onStatus('COMPLETED') },
      ...cashItem,
      ...(started(b) ? [{ label: "Client didn't come (no-show)", onSelect: () => onNoShow(true) }] : []),
      { label: 'Cancel booking', onSelect: () => onStatus('CANCELLED'), danger: true },
    ];
    return <Menu label={`Update booking for ${b.clientName}`} trigger={<Pill tone="info">Booked</Pill>} items={items} />;
  }
  if (b.status === 'IN_PROGRESS') {
    return (
      <span className="row" style={{ gap: 6 }}>
        {cashItem.length > 0 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onCash}>Cash</button>}
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onStatus('COMPLETED')}>Done</button>
      </span>
    );
  }
  if (b.status === 'COMPLETED' && cashItem.length > 0) {
    return <Menu label={`Payment for ${b.clientName}`} trigger={<Pill tone="ok">Completed</Pill>} items={cashItem} />;
  }
  if (b.noShow) {
    // A no-show can be undone only on the day of the visit (salon time).
    if (b.bookingDate === todayIn(b.timeZone)) {
      return <Menu label={`No-show for ${b.clientName}`} trigger={<Pill tone="danger">No-show</Pill>} items={[{ label: 'Undo no-show', onSelect: () => onNoShow(false) }]} />;
    }
    return <Pill tone="danger">No-show</Pill>;
  }
  if (b.status === 'COMPLETED') return <Pill tone="ok">Completed</Pill>;
  return <Pill tone={b.lateCancel ? 'warn' : toneFor(b.status)}>{b.lateCancel ? 'Late cancel' : 'Cancelled'}</Pill>;
}

// ------------------------------------------------------------------ walk-in

interface Availability {
  date: string;
  timeZone?: string;
  durationMinutes?: number;
  open?: string | null;
  close?: string | null;
  closed?: boolean;
  stylistOnLeave?: boolean;
  chairs?: number | null;
  slots: { time: string; available: boolean }[];
}

interface StylistLite {
  userId: number;
  fullName: string;
  avatarUrl?: string | null;
}

/** Staff book a walk-in: service, stylist, day, a free time, and the client's name and phone. */
export function WalkInModal({ salonId, initialDate, onClose, onBooked }: { salonId: number | null; initialDate: string; onClose: () => void; onBooked: () => void }) {
  const toast = useToast();
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today(), i)), []);
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [stylistId, setStylistId] = useState<number | null>(null);
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [done, setDone] = useState<Booking | null>(null);

  const services = useQuery({
    queryKey: ['staff', 'walkin-services', salonId],
    queryFn: () => api.get<Service[]>(`/catalog/services${salonId ? `?salonId=${salonId}` : ''}`).then((l) => l.filter((s) => s.active)),
  });
  const stylists = useQuery({
    queryKey: ['staff', 'stylists', salonId],
    queryFn: () => api.get<StylistLite[]>(`/catalog/stylists?salonId=${salonId}`),
    enabled: salonId != null,
  });
  const service = services.data?.find((s) => s.id === serviceId) ?? null;
  const fixedStylist = service?.stylistId != null;
  const effStylist = fixedStylist ? service!.stylistId! : stylistId;
  const effSalon = service?.salonId ?? salonId;

  const slots = useQuery({
    queryKey: ['staff', 'availability', serviceId, date, effStylist, effSalon],
    queryFn: () => {
      const q = [`date=${date}`];
      if (effStylist != null) q.push(`stylistId=${effStylist}`);
      if (effSalon != null) q.push(`salonId=${effSalon}`);
      return api.get<Availability>(`/catalog/services/${serviceId}/availability?${q.join('&')}`);
    },
    enabled: serviceId != null,
  });
  useEffect(() => setTime(null), [serviceId, date, effStylist]);

  const book = useMutation({
    mutationFn: () =>
      api.post<Booking>('/catalog/bookings', {
        serviceId,
        date,
        startTime: time,
        stylistId: effStylist,
        salonId: effSalon,
        clientName: name.trim(),
        clientPhone: phone.trim(),
        notes: notes.trim() || null,
      }),
    onSuccess: (b) => {
      setDone(b);
      onBooked();
    },
    onError: (e) => {
      toast(errorText(e), true);
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) slots.refetch();
    },
  });

  const confirm = () => {
    if (!name.trim()) {
      setNameError("Enter the client's name");
      toast("Enter the client's name", true);
      return;
    }
    setNameError(null);
    book.mutate();
  };

  const a = slots.data;
  const free = (a?.slots ?? []).filter((s) => s.available);
  const zone = zoneLabel(a?.timeZone);

  if (done) {
    return (
      <Modal open onClose={onClose} title={`Booked for ${done.clientName || 'the client'}`} actions={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
        <div className="stack center" style={{ textAlign: 'center' }}>
          <CheckCircle2 size={40} color="var(--ok)" aria-hidden="true" />
          <p className="bold">{done.serviceName}</p>
          <p className="muted">{shortDate(done.bookingDate)} · {time12(done.startTime)} ({zoneLabel(done.timeZone)})</p>
          {done.stylistName && <p className="muted">with {done.stylistName}</p>}
          {done.salonName && <p className="muted">{done.salonName}</p>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Book a walk-in"
      actions={
        <>
          <span className="grow small muted" style={{ textAlign: 'left' }}>
            {time ? `${shortDate(date)} · ${time12(time)}` : 'Pick a time'}
            {service ? ` · ${usd(service.discountPrice ?? service.price)}` : ''}
          </span>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!time || book.isPending} onClick={confirm}>{book.isPending ? 'Booking…' : 'Confirm'}</button>
        </>
      }
    >
      <div className="stack">
        <Field label="Service" htmlFor="wi-service">
          {services.isLoading ? (
            <Spinner />
          ) : (
            <select id="wi-service" className="select" value={serviceId ?? ''} onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              setServiceId(id);
              const s = services.data?.find((x) => x.id === id);
              if (s?.stylistId != null) setStylistId(s.stylistId);
            }}>
              <option value="">Choose a service</option>
              {(services.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name} · {minutesLabel(s.durationMinutes)} · {usd(s.discountPrice ?? s.price)}</option>
              ))}
            </select>
          )}
        </Field>
        {services.error != null && <Banner tone="danger">{errorText(services.error)}</Banner>}

        {service && (
          <>
            <div className="field">
              <span className="label">Stylist</span>
              {fixedStylist ? (
                <p className="bold small">{service.stylistName} (their own service)</p>
              ) : (
                <div className="chips" role="group" aria-label="Stylist">
                  {(stylists.data ?? []).map((st) => (
                    <button key={st.userId} type="button" className="chip" aria-pressed={stylistId === st.userId} onClick={() => setStylistId(st.userId)}>
                      <Avatar name={st.fullName} url={st.avatarUrl} size={22} /> {st.fullName}
                    </button>
                  ))}
                  <button type="button" className="chip" aria-pressed={stylistId == null} onClick={() => setStylistId(null)}>Any</button>
                </div>
              )}
            </div>

            <div className="field">
              <span className="label">Date</span>
              <DayStrip days={days} value={date} onChange={setDate} />
            </div>

            <div className="field">
              <span className="label">Time ({zone})</span>
              {a && !slots.isFetching && !a.closed && a.open && a.close && (
                <p className="tiny muted">Open {time12(a.open)} – {time12(a.close)}{a.chairs != null ? ` · ${plural(a.chairs, 'chair')}` : ''}</p>
              )}
              {slots.isLoading || slots.isFetching ? (
                <Spinner />
              ) : slots.error ? (
                <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(slots.error)}</p>
              ) : free.length === 0 ? (
                <p className="small muted">
                  {a?.closed ? 'The salon is closed on this day. Please pick another day.' : `No free times this day. Try another day${effStylist != null && !fixedStylist ? ' or "Any" stylist' : ''}.`}
                </p>
              ) : (
                <div className="chips" role="group" aria-label="Free times">
                  {free.map((s) => (
                    <button key={s.time} type="button" className="chip" aria-pressed={time === s.time} onClick={() => setTime(s.time)}>{time12(s.time)}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid-2">
              <Field label="Client name" htmlFor="wi-name" error={nameError}>
                <input id="wi-name" className="input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Phone (optional)" htmlFor="wi-phone">
                <input id="wi-phone" className="input" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
            </div>
            <Field label="Notes (optional)" htmlFor="wi-notes">
              <textarea id="wi-notes" className="textarea" maxLength={500} rows={2} placeholder="Anything your stylist should know" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Manager's and admin's Bookings page (admin: every salon, with a salon filter). */
export function StaffBookings() {
  return <BookingsBoard />;
}

/** The stylist's own calendar. */
export function StaffCalendar() {
  return <BookingsBoard mineOnly />;
}
