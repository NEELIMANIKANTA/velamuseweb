import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent, CheckCircle2, ChevronRight, Hourglass, Images, Lock, Pencil, Ticket } from 'lucide-react';
import { api, ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BOOKING_OFF_NOTE, useFeatures } from '@/lib/features';
import { addDays, minutesLabel, parseYmd, shortDate, time12, today, usd, weekdayShort, ymd, zoneLabel } from '@/lib/format';
import type { Booking, Service } from '@/lib/types';
import { Avatar, Card, Empty, ErrorState, Field, Modal, PageHeader, Spinner, useToast } from '@/components/ui';
import { useBillingMe } from '@/features/billing/shared';
import type { BookingPreview, MemberPerks } from '@/features/billing/types';
import { PQK, kindLabel, useMyPackages, usePackage } from '@/features/packages/shared';
import type { Pkg } from '@/features/packages/types';
import { BackLink, QK, distanceLabel, fetchMyBookings, fetchServices, priceOf, useSalons, useService, whenLabel } from './shared';

interface Slot {
  time: string;
  available: boolean;
  past?: boolean;
  chairsFree?: number;
}
interface Availability {
  date: string;
  timeZone?: string;
  durationMinutes?: number;
  open?: string | null;
  close?: string | null;
  closed?: boolean;
  stylistOnLeave?: boolean;
  chairs?: number | null;
  waitlistOpen?: boolean;
  slots?: Slot[];
}
interface Stylist {
  userId: number;
  fullName: string;
  avatarUrl?: string | null;
  licensed?: boolean;
}

const num = (v: string | null) => (v && Number(v) > 0 ? Number(v) : null);

/** A one-visit package is booked like one long service: its total time, its price, no single stylist. */
function packageAsService(p: Pkg): Service {
  return {
    id: p.id, name: p.name, category: 'Package', price: p.price, discountPrice: null, durationMinutes: p.durationMinutes ?? 0,
    salonId: p.salonId, salonName: p.salonName, stylistId: null, active: true, imageUrl: p.imageUrl,
  };
}

/**
 * Book a visit: service, studio (nearest first), stylist or Any, a 21-day date strip, live free times in salon time,
 * waitlist on full days, notes. Reschedule = book the new time, then cancel the old visit as a reschedule.
 */
/** "Pacific time", or "local time" when the salon's time zone has no short name. */
function zoneTime(tz?: string | null): string {
  const z = zoneLabel(tz);
  return z === 'salon time' ? 'local time' : `${z} time`;
}

export default function BookVisit() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const [paramPackageId] = useState(() => num(params.get('packageId')));
  const [paramServiceId] = useState(() => (paramPackageId != null ? null : num(params.get('serviceId'))));
  const packageMode = paramPackageId != null;
  const [rescheduleId] = useState(() => params.get('reschedule') || null);
  // "Book your refresh": the stylist from the last consultation, unless the service has its own.
  const [paramStylistId] = useState(() => num(params.get('stylistId')));
  const [initialDate] = useState(() => {
    const d = params.get('date');
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ymd(today());
  });

  const svcQ = useService(paramServiceId);
  const pkgQ = usePackage(paramPackageId);
  const pkg = packageMode ? pkgQ.data ?? null : null;
  const bookingsQ = useQuery({ queryKey: QK.bookings, queryFn: fetchMyBookings, enabled: !!rescheduleId });
  const rescheduling = rescheduleId ? (bookingsQ.data ?? []).find((b) => b.bookingId === rescheduleId) ?? null : null;
  const canPickStudio = !rescheduleId;

  const [service, setService] = useState<Service | null>(null);
  const [salonId, setSalonId] = useState<number | null>(() => num(params.get('salonId')) ?? user?.salonId ?? null);
  /** Whether this business takes online bookings (its own switch and the platform's). */
  const here = useFeatures(salonId);
  const [stylistId, setStylistId] = useState<number | null>(null);
  const [date, setDate] = useState(initialDate);
  const [pick, setPick] = useState<{ key: string; time: string } | null>(null);
  const [notes, setNotes] = useState('');
  const [joinedKey, setJoinedKey] = useState<string | null>(null);
  const [done, setDone] = useState<Booking | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [ready, setReady] = useState(paramServiceId == null && !packageMode && !rescheduleId);
  // Pay with a set of visits the client has: null = the default (the first that fits), 'pay' = pay as usual.
  const [payChoice, setPayChoice] = useState<number | 'pay' | null>(null);
  const [atStudio, setAtStudio] = useState(false);

  // Start from the service (and the visit being moved) once they are loaded.
  useEffect(() => {
    if (ready) return;
    if (paramServiceId != null && svcQ.isLoading) return;
    if (packageMode && pkgQ.isLoading) return;
    if (rescheduleId && bookingsQ.isLoading) return;
    const s = packageMode ? (pkgQ.data ? packageAsService(pkgQ.data) : null) : svcQ.data ?? null;
    setService(s);
    if (s?.salonId != null) setSalonId(s.salonId);
    setStylistId(s?.stylistId ?? rescheduling?.stylistId ?? paramStylistId ?? null);
    setReady(true);
  }, [ready, paramServiceId, svcQ.isLoading, svcQ.data, packageMode, pkgQ.isLoading, pkgQ.data, rescheduleId, bookingsQ.isLoading, rescheduling, paramStylistId]);

  const salonsQ = useSalons();
  const salons = canPickStudio ? (salonsQ.data ?? []) : [];
  useEffect(() => {
    if (salonId == null && canPickStudio && salons.length) setSalonId(salons[0].salonId);
  }, [salonId, canPickStudio, salons]);

  const servicesQ = useQuery({
    queryKey: QK.services(salonId),
    queryFn: () => fetchServices(salonId),
    enabled: ready && !service && paramServiceId == null && !packageMode,
  });

  const stylistsQ = useQuery({
    queryKey: ['client', 'stylists', salonId],
    queryFn: () => api.get<Stylist[]>(`/catalog/stylists?salonId=${salonId}`),
    enabled: salonId != null,
  });

  const availKey = service ? `${packageMode ? 'p' : ''}${service.id}|${date}|${stylistId ?? ''}|${salonId ?? ''}` : '';
  const availQ = useQuery({
    queryKey: ['client', 'availability', availKey],
    queryFn: () => {
      const q = new URLSearchParams({ date });
      if (stylistId != null) q.set('stylistId', String(stylistId));
      if (salonId != null) q.set('salonId', String(salonId));
      return api.get<Availability>(`/catalog/${packageMode ? 'packages' : 'services'}/${service!.id}/availability?${q}`);
    },
    enabled: !!service,
    staleTime: 0,
  });
  const a = availQ.data;
  const time = pick?.key === availKey ? pick.time : null;
  const free = (a?.slots ?? []).filter((x) => x.available);
  const zone = zoneLabel(a?.timeZone);
  // Everyone can book 90 days ahead; members may get extra days.
  const client = user?.activeRole === 'ROLE_CLIENT';
  const perksQ = useQuery({
    queryKey: ['client', 'member-perks', salonId],
    queryFn: () => api.get<MemberPerks>(`/billing/member-perks?salonId=${salonId}`),
    enabled: client && salonId != null,
    retry: false,
    staleTime: 60_000,
  });
  const extraDays = Math.max(0, perksQ.data?.bookAheadDays ?? 0);
  const maxAhead = 90 + extraDays;
  const days = useMemo(() => Array.from({ length: maxAhead + 1 }, (_, i) => ymd(addDays(today(), i))), [maxAhead]);
  const lastDay = days[days.length - 1];
  const stripRef = useRef<HTMLDivElement>(null);
  function jumpTo(d: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < days[0] || d > lastDay) return;
    setDate(d);
    window.requestAnimationFrame(() =>
      stripRef.current?.querySelector(`[data-day="${d}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }),
    );
  }

  // What the studio asks the client to pay when booking (deposit or full price), if anything.
  const payPrice = service ? priceOf(service) : null;
  const previewQ = useQuery({
    queryKey: ['client', 'pay-preview', salonId, payPrice],
    queryFn: () => api.get<BookingPreview>(`/billing/booking-preview?salonId=${salonId}&price=${payPrice}`),
    enabled: salonId != null && payPrice != null,
    retry: false,
  });
  const pv = previewQ.data;

  // Sets of visits the client can use for this service at this studio (a visit being moved keeps its own).
  const mineQ = useMyPackages(client && !packageMode && !!service);
  const reschedPurchaseId = rescheduling?.packagePurchaseId ?? null;
  const usable = useMemo(() => {
    if (packageMode || !service) return [];
    return (mineQ.data ?? [])
      .filter((m) => m.id === reschedPurchaseId || (m.status === 'ACTIVE' && (m.salonId == null || m.salonId === salonId) && m.credits.some((c) => c.serviceId === service.id && c.left > 0)))
      .sort((a, b) => (a.id === reschedPurchaseId ? -1 : b.id === reschedPurchaseId ? 1 : 0));
  }, [packageMode, service, mineQ.data, reschedPurchaseId, salonId]);
  const purchase = payChoice === 'pay' ? null : usable.find((m) => m.id === payChoice) ?? usable[0] ?? null;
  const creditsLeft = (m: { credits: { serviceId: number; left: number }[] }) => m.credits.find((c) => c.serviceId === service?.id)?.left ?? 0;

  // A prepaid visit costs nothing now; packages never get the member discount.
  const payOnline = !purchase && pv?.required ? pv : null;
  // The studio also takes payment at the studio: the client can choose not to pay online.
  const cashOk = !!payOnline && !!pv?.cashAllowed;
  const pay = cashOk && atStudio ? null : payOnline;
  const memberPct = packageMode || purchase ? 0 : pv?.discountPercent ?? 0;
  const memberPrice = memberPct > 0 && pv?.memberPrice != null ? pv.memberPrice : null;
  const depositWaived = !purchase && !!pv?.depositWaived;

  // Not a member here, but memberships are on offer: a small "Members save" hint.
  const billingMe = useBillingMe(client);
  const isMember = memberPct > 0 || depositWaived || (pv?.memberships?.length ?? 0) > 0 || (perksQ.data?.memberships?.length ?? 0) > 0;
  const offers = [...(billingMe.data?.clientPlans ?? []), ...(billingMe.data?.studioPlans ?? [])].filter((p) => p.salonId == null || p.salonId === salonId);
  const bestOffer = offers.reduce((m, p) => Math.max(m, p.discountPercent ?? 0), 0);
  const showOffer = client && !isMember && offers.length > 0 && !packageMode && !purchase;
  const confirmLabel = pay ? (pay.deposit ? `Pay ${usd(pay.amount)} deposit to confirm` : `Pay ${usd(pay.amount)} to confirm`) : 'Confirm';

  const book = useMutation({
    mutationFn: async () => {
      const b = await api.post<Booking>('/catalog/bookings', {
        ...(packageMode ? { packageId: service!.id } : { serviceId: service!.id }),
        ...(purchase ? { packagePurchaseId: purchase.id } : {}),
        date,
        startTime: time,
        stylistId,
        salonId,
        clientName: null,
        clientPhone: null,
        notes: notes.trim() || null,
        // The server frees the old time and sends one "Booking rescheduled" message.
        rescheduleOf: rescheduleId,
        payAtStudio: cashOk && atStudio,
      });
      // Waiting for payment: keep the visit being moved until the new one is paid for.
      if (b.payment?.required) return b;
      if (rescheduleId) {
        try {
          await api.post(`/catalog/bookings/${encodeURIComponent(rescheduleId)}/status`, { status: 'CANCELLED', reschedule: true });
        } catch {
          /* the new visit is booked; the old one can still be cancelled from Bookings */
        }
      }
      return b;
    },
    onSuccess: (b) => {
      qc.invalidateQueries({ queryKey: QK.bookings });
      qc.invalidateQueries({ queryKey: QK.waitlist });
      qc.invalidateQueries({ queryKey: PQK.mine });
      if (b.payment?.required && b.payment.url) {
        setRedirecting(true);
        window.location.assign(b.payment.url);
        return;
      }
      setDone(b);
    },
    onError: (e) => {
      toast(errorText(e), true);
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) availQ.refetch();
    },
  });

  const join = useMutation({
    mutationFn: () => api.post('/catalog/waitlist', { serviceId: service!.id, date, stylistId, salonId }),
    onSuccess: () => {
      setJoinedKey(availKey);
      qc.invalidateQueries({ queryKey: QK.waitlist });
      toast(`You're on the waitlist for ${shortDate(date)}. We'll let you know if a time opens.`);
    },
    onError: (e) => toast(errorText(e), true),
  });

  function chooseService(x: Service) {
    setService(x);
    if (x.stylistId != null) setStylistId(x.stylistId);
    if (x.salonId != null) setSalonId(x.salonId);
  }

  const s = service;
  const fixedStylist = s?.stylistId != null;
  const title = rescheduleId ? 'Reschedule' : packageMode ? 'Book a package' : 'Book a visit';

  if (!here.booking && !redirecting && !done) {
    return (
      <>
        <BackLink to="/app/bookings" />
        <Empty title="Online booking is off" message={BOOKING_OFF_NOTE} />
      </>
    );
  }
  if (!ready) return <Spinner />;
  if (redirecting) {
    return (
      <div style={{ maxWidth: 520, margin: '48px auto' }}>
        <Card>
          <div className="stack" style={{ justifyItems: 'center', textAlign: 'center', gap: 12 }}>
            <Lock size={28} color="var(--bronze)" aria-hidden="true" />
            <p className="bold" style={{ fontSize: 18 }} role="status">Taking you to secure payment…</p>
            <p className="small muted">Your time is held for 30 minutes while you pay.</p>
            <span className="spinner" aria-hidden="true" />
          </div>
        </Card>
      </div>
    );
  }
  if (paramServiceId != null && svcQ.error) return <ErrorState error={errorText(svcQ.error)} onRetry={() => svcQ.refetch()} />;
  if (packageMode && pkgQ.error && !(pkgQ.error instanceof ApiError && pkgQ.error.status < 500)) return <ErrorState error={errorText(pkgQ.error)} onRetry={() => pkgQ.refetch()} />;
  if (packageMode && (!s || pkg?.kind !== 'BUNDLE' || pkg.available === false)) {
    return (
      <>
        <BackLink to="/app/home" />
        <Empty title="This package can't be booked right now" message="It may have been removed, or one of its services isn't offered at the moment." />
      </>
    );
  }
  if (paramServiceId != null && !s) {
    return (
      <>
        <BackLink to="/app/home" />
        <Empty title="This service isn't available" message="It may have been removed from the menu." />
      </>
    );
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <BackLink to="/app/bookings" />
      <PageHeader
        title={title}
        sub={rescheduling ? `Moving ${rescheduling.serviceName} on ${whenLabel(rescheduling)}. Your current time is released once the new one is booked.` : undefined}
      />

      <p className="cl-label">{packageMode ? 'Package' : 'Service'}</p>
      {!s ? (
        servicesQ.isLoading ? (
          <Spinner />
        ) : servicesQ.error ? (
          <ErrorState error={errorText(servicesQ.error)} onRetry={() => servicesQ.refetch()} />
        ) : (servicesQ.data ?? []).length === 0 ? (
          <Empty title="No services at this studio yet" message="Try another studio." />
        ) : (
          <div className="grid-2">
            {(servicesQ.data ?? []).map((x) => (
              <Card key={x.id} className="tight" onClick={() => chooseService(x)}>
                <div className="row">
                  <div className="grow">
                    <p className="bold">{x.name}</p>
                    <p className="small muted">{minutesLabel(x.durationMinutes)} · {usd(priceOf(x))}</p>
                  </div>
                  <ChevronRight size={18} aria-hidden="true" />
                </div>
              </Card>
            ))}
          </div>
        )
      ) : pkg ? (
        <Card>
          <div className="row-top">
            <div className="grow">
              <p className="row" style={{ gap: 6 }}>
                <Ticket size={16} color="var(--bronze)" aria-hidden="true" />
                <span className="tiny bold" style={{ color: 'var(--bronze)' }}>{kindLabel(pkg)} · {pkg.items.length} services</span>
              </p>
              <p className="bold" style={{ fontSize: 16, marginTop: 2 }}>{pkg.name}</p>
              <p className="small muted">{pkg.items.map((i) => i.serviceName).join(' + ')}</p>
              <p className="small muted">{minutesLabel(s.durationMinutes)} in total{pkg.salonName ? ` · ${pkg.salonName}` : ''}</p>
            </div>
            <span style={{ display: 'grid', justifyItems: 'end', textAlign: 'right' }}>
              {pkg.regularPrice != null && pkg.regularPrice > pkg.price && <span className="small bl-strike">{usd(pkg.regularPrice)}</span>}
              <span className="cl-price" style={{ fontSize: 20 }}>{usd(pkg.price)}</span>
              <span className="tiny muted">Package price</span>
            </span>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="row">
            <div className="grow">
              <p className="bold" style={{ fontSize: 16 }}>{s.name}</p>
              <p className="small muted">{minutesLabel(s.durationMinutes)}{s.salonName ? ` · ${s.salonName}` : ''}</p>
            </div>
            {purchase ? (
              <span style={{ display: 'grid', justifyItems: 'end', textAlign: 'right' }}>
                <span className="small bl-strike">{usd(priceOf(s))}</span>
                <span className="pk-prepaid">Prepaid</span>
              </span>
            ) : memberPrice != null ? (
              <span style={{ display: 'grid', justifyItems: 'end', textAlign: 'right' }}>
                <span className="small bl-strike">{usd(priceOf(s))}</span>
                <span className="cl-price" style={{ fontSize: 20 }}>{usd(memberPrice)}</span>
                <span className="tiny bl-member-price">Member price · {memberPct}% off</span>
              </span>
            ) : (
              <span className="cl-price" style={{ fontSize: 20 }}>{usd(priceOf(s))}</span>
            )}
            {paramServiceId == null && (
              <button className="icon-btn" aria-label="Change service" onClick={() => setService(null)}>
                <Pencil size={16} />
              </button>
            )}
          </div>
        </Card>
      )}

      {s && usable.length > 0 && (
        <>
          <p className="cl-label">How to pay</p>
          <div className="pk-choices" role="group" aria-label="How to pay">
            {usable.map((m) => (
              <button key={m.id} type="button" className="pk-choice" aria-pressed={purchase?.id === m.id} onClick={() => setPayChoice(m.id)}>
                <span className="dot" aria-hidden="true" />
                <span style={{ minWidth: 0 }}>
                  <span className="bold" style={{ display: 'block' }}>Use my package · {creditsLeft(m)} left</span>
                  <span className="tiny muted" style={{ display: 'block', overflowWrap: 'anywhere' }}>{m.packageName}. Nothing to pay now.</span>
                </span>
              </button>
            ))}
            <button type="button" className="pk-choice" aria-pressed={!purchase} onClick={() => setPayChoice('pay')}>
              <span className="dot" aria-hidden="true" />
              <span style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: 'block' }}>Pay as usual</span>
                <span className="tiny muted" style={{ display: 'block' }}>
                  {usd(pv?.memberPrice != null && (pv.discountPercent ?? 0) > 0 ? pv.memberPrice : priceOf(s))}
                  {pv?.required ? (pv.deposit ? ', deposit when booking' : ', paid when booking') : ', at the studio'}
                </span>
              </span>
            </button>
          </div>
        </>
      )}

      {s && cashOk && payOnline && (
        <>
          <p className="cl-label">Payment</p>
          <div className="pk-choices" role="group" aria-label="Payment">
            <button type="button" className="pk-choice" aria-pressed={!atStudio} onClick={() => setAtStudio(false)}>
              <span className="dot" aria-hidden="true" />
              <span style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: 'block' }}>Pay now by card</span>
                <span className="tiny muted" style={{ display: 'block' }}>
                  {payOnline.deposit ? `${usd(payOnline.amount)} deposit now, the rest at the studio.` : `${usd(payOnline.amount)} now, through secure checkout.`}
                </span>
              </span>
            </button>
            <button type="button" className="pk-choice" aria-pressed={atStudio} onClick={() => setAtStudio(true)}>
              <span className="dot" aria-hidden="true" />
              <span style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: 'block' }}>Pay at the studio</span>
                <span className="tiny muted" style={{ display: 'block' }}>Nothing to pay now. Pay in cash or by card when you arrive.</span>
              </span>
            </button>
          </div>
        </>
      )}

      {s && showOffer && (
        <p style={{ marginTop: 8 }}>
          <Link to="/app/membership" className="bl-save">
            <BadgePercent size={15} aria-hidden="true" /> {bestOffer > 0 ? `Members save ${bestOffer}%` : 'See memberships'}
          </Link>
        </p>
      )}

      {s && (
        <>
          {canPickStudio && s.salonId == null && salons.length > 1 && (
            <>
              <p className="cl-label">Studio</p>
              <div className="chips" role="group" aria-label="Studio">
                {salons.map((x) => (
                  <button
                    key={x.salonId}
                    type="button"
                    className="chip"
                    aria-pressed={salonId === x.salonId}
                    onClick={() => {
                      setSalonId(x.salonId);
                      setStylistId(null);
                    }}
                  >
                    {distanceLabel(x) ? `${x.name} · ${distanceLabel(x)}` : x.name}
                  </button>
                ))}
              </div>
            </>
          )}

          <p className="cl-label">Stylist</p>
          {fixedStylist ? (
            <p className="bold">{s.stylistName} (their own service)</p>
          ) : (
            <div className="chips" role="group" aria-label="Stylist">
              {(stylistsQ.data ?? []).map((st) => (
                <button key={st.userId} type="button" className="chip" aria-pressed={stylistId === st.userId} onClick={() => setStylistId(st.userId)}>
                  <Avatar name={st.fullName} url={st.avatarUrl} size={22} /> {st.fullName}
                </button>
              ))}
              <button type="button" className="chip" aria-pressed={stylistId == null} onClick={() => setStylistId(null)}>
                Any
              </button>
            </div>
          )}

          <p className="cl-label">Date</p>
          <div className="scroll-x" role="group" aria-label="Date" ref={stripRef}>
            {days.map((d) => {
              const dt = parseYmd(d);
              return (
                <button key={d} type="button" className="day" data-day={d} aria-pressed={d === date} aria-label={shortDate(dt)} onClick={() => setDate(d)}>
                  <span className="dow">{weekdayShort(dt)}</span>
                  <span className="dn">{dt.getDate()}</span>
                </button>
              );
            })}
          </div>

          <div className="row wrap" style={{ gap: 10, marginTop: 10 }}>
            <label className="small row" style={{ gap: 8 }} htmlFor="book-date">
              <span className="muted">Or pick a date</span>
              <input
                id="book-date"
                className="input"
                type="date"
                style={{ width: 'auto', minHeight: 38 }}
                min={days[0]}
                max={lastDay}
                value={date}
                onChange={(e) => jumpTo(e.target.value)}
              />
            </label>
            <span className="tiny muted">
              Book up to {maxAhead} days ahead{extraDays > 0 ? ` (${extraDays} extra days are a member perk)` : ''}.
            </span>
          </div>

          <p className="cl-label">Time ({zone})</p>
          {!availQ.isLoading && a && !a.closed && a.open && a.close && (
            <p className="small muted" style={{ marginBottom: 10 }}>
              Open {time12(a.open)} – {time12(a.close)}
              {a.chairs != null ? ` · ${a.chairs} chair${a.chairs === 1 ? '' : 's'}` : ''}
            </p>
          )}
          {availQ.isLoading ? (
            <Spinner />
          ) : availQ.error ? (
            <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(availQ.error)}</p>
          ) : free.length === 0 ? (
            <>
              <p className="muted">
                {a?.closed
                  ? 'The salon is closed on this day. Please pick another day.'
                  : `No free times this day. Try another day${stylistId != null ? ' or "Any" stylist' : ''}.`}
              </p>
              {a?.waitlistOpen && !rescheduleId && !packageMode && joinedKey !== availKey && (
                <Card style={{ marginTop: 12 }}>
                  <div className="row wrap">
                    <Hourglass size={22} color="var(--bronze)" aria-hidden="true" />
                    <p className="grow small" style={{ minWidth: 180 }}>Fully booked. Join the waitlist and we'll tell you if a time opens up.</p>
                    <button className="btn btn-ghost btn-sm" disabled={join.isPending} onClick={() => join.mutate()}>
                      {join.isPending ? 'Joining…' : 'Join waitlist'}
                    </button>
                  </div>
                </Card>
              )}
            </>
          ) : (
            <div className="cl-slots" role="group" aria-label={`Times, ${zone}`}>
              {free.map((x) => (
                <button key={x.time} type="button" className="chip" aria-pressed={time === x.time} onClick={() => setPick({ key: availKey, time: x.time })}>
                  {time12(x.time)}
                </button>
              ))}
            </div>
          )}

          <div style={{ marginTop: 22 }}>
            <Field label="Notes (optional)" htmlFor="book-notes" hint={`${notes.length}/500`}>
              <textarea
                id="book-notes"
                className="textarea"
                maxLength={500}
                placeholder="Anything your stylist should know"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
            {user?.activeRole === 'ROLE_CLIENT' && (
              <p className="tiny muted" style={{ marginTop: 6 }}>Have a look in mind? After booking you can add inspiration photos for your stylist.</p>
            )}
          </div>

          <div className="cl-sticky">
            <Card>
              <div className="row wrap">
                <div className="grow" style={{ minWidth: 180 }}>
                  <p className="bold">{time ? `${shortDate(date)} · ${time12(time)}` : 'Pick a time'}</p>
                  <p className="small muted ellipsis">
                    {s.name} ·{' '}
                    {purchase ? (
                      <span className="pk-prepaid">Prepaid · {purchase.packageName}</span>
                    ) : memberPrice != null ? (
                      <><span className="bl-strike">{usd(priceOf(s))}</span> <span className="bl-member-price">{usd(memberPrice)}</span></>
                    ) : usd(priceOf(s))}
                  </p>
                  {purchase && <p className="tiny muted">Uses 1 of your {creditsLeft(purchase)} visits left. No deposit.</p>}
                  {pkg && <p className="tiny muted">Package price for the whole visit ({minutesLabel(s.durationMinutes)}).</p>}
                  {(memberPrice != null || depositWaived) && (
                    <p className="tiny bl-member-price">
                      {[memberPrice != null ? `Member price, ${memberPct}% off` : null, depositWaived ? 'No deposit — member perk' : null].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {cashOk && atStudio && <p className="tiny muted">Pay at the studio when you arrive.</p>}
                  {pay && (
                    <p className="tiny muted">
                      {pay.deposit ? `${usd(pay.amount)} deposit now, the rest at the studio.` : 'Paid now through Stripe.'} Your time is held for 30 minutes while you pay.
                    </p>
                  )}
                </div>
                <button className="btn btn-primary" disabled={!time || book.isPending || previewQ.isLoading} onClick={() => book.mutate()}>
                  {book.isPending ? (pay ? 'Starting payment…' : 'Booking…') : confirmLabel}
                </button>
              </div>
            </Card>
          </div>
        </>
      )}

      <Modal
        open={!!done}
        onClose={() => navigate('/app/bookings', { replace: true })}
        title={rescheduleId ? 'Visit rescheduled' : 'Booking confirmed'}
        actions={
          <button className="btn btn-primary" onClick={() => navigate('/app/bookings', { replace: true })}>
            Done
          </button>
        }
      >
        {done && (
          <div className="stack" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 10 }}>
              <CheckCircle2 size={28} color="var(--ok)" aria-hidden="true" />
              <p className="muted" style={{ margin: 0 }}>
                {rescheduleId ? 'Your visit is at the new time below. The old time has been cancelled.' : 'Your visit is booked. Here are the details.'}
              </p>
            </div>
            <dl className="confirm-rows">
              <dt>{done.packageId && !done.packagePurchaseId ? 'Package' : 'Service'}</dt>
              <dd>{done.packageId && !done.packagePurchaseId ? done.packageName ?? done.serviceName : done.serviceName}</dd>
              {done.packageId && !done.packagePurchaseId ? (<><dt>Price</dt><dd>{usd(done.price)} package price</dd></>) : null}
              {done.packagePurchaseId ? (<><dt>Paid with</dt><dd className="pk-prepaid">Prepaid · {done.packageName}</dd></>) : null}
              <dt>Date &amp; time</dt>
              <dd>{whenLabel(done)} <span className="muted">({zoneTime(done.timeZone ?? a?.timeZone)})</span></dd>
              {done.stylistName && (<><dt>Stylist</dt><dd>{done.stylistName}</dd></>)}
              {done.salonName && (<><dt>Studio</dt><dd>{done.salonName}</dd></>)}
              {done.memberDiscountPercent ? (
                <><dt>Price</dt><dd>{usd(done.price)} member price <span className="muted">({done.memberDiscountPercent}% off {usd(done.listPrice ?? undefined)})</span></dd></>
              ) : null}
            </dl>
            <p className="small muted" style={{ margin: 0 }}>
              We've also sent this to your notifications. You can change or cancel it any time from Bookings.
            </p>
            {user?.activeRole === 'ROLE_CLIENT' && (
              <Link to="/app/inspiration" className="btn btn-ghost btn-sm" style={{ justifySelf: 'start' }}>
                <Images size={16} aria-hidden="true" /> Add inspiration for your stylist
              </Link>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
