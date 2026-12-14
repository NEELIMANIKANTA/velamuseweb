import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BOOKING_OFF_NOTE, useFeatures } from '@/lib/features';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CalendarPlus, CreditCard, Hourglass, Navigation, Plus, Star } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { parseYmd, shortDate, time12, usd } from '@/lib/format';
import type { Booking, Salon, WaitlistSpot } from '@/lib/types';
import { Banner, Card, Confirm, DateBlock, Empty, Load, Modal, PageHeader, Pill, toneFor, useToast } from '@/components/ui';
import '@/features/billing/billing.css';
import { QK, bookLink, bookingStart, directionsUrl, fetchMyBookings, isUpcoming, savedSalonId, statusLabel, useSalons, whenLabel } from './shared';

type Tab = 'Upcoming' | 'Past' | 'Cancelled';

/** The client's visits: upcoming (with waitlist spots), past and cancelled. */
export default function ClientBookings() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const bookingsQ = useQuery({ queryKey: QK.bookings, queryFn: fetchMyBookings });
  const waitQ = useQuery({ queryKey: QK.waitlist, queryFn: () => api.get<WaitlistSpot[]>('/catalog/waitlist/mine') });
  const salonsQ = useSalons();
  const [tab, setTab] = useState<Tab>('Upcoming');
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [rating, setRating] = useState<Booking | null>(null);
  const [params, setParams] = useSearchParams();

  // Back from Stripe without paying: the time stays held for a while, so they can still finish.
  useEffect(() => {
    if (params.get('payment') === 'canceled') {
      toast("Payment wasn't finished. Your time is held for a little while. Use Pay now to finish booking.");
      qc.invalidateQueries({ queryKey: QK.bookings });
      const next = new URLSearchParams(params);
      next.delete('payment');
      setParams(next, { replace: true });
    }
  }, [params, setParams, toast, qc]);

  const payNow = useMutation({
    mutationFn: (b: Booking) =>
      api.post<{ required: boolean; url?: string; paid?: boolean }>(`/billing/bookings/${encodeURIComponent(b.bookingId)}/pay`),
    onSuccess: (r) => {
      if (r.required && r.url) {
        toast('Taking you to secure payment…');
        window.location.assign(r.url);
        return;
      }
      toast(r.paid ? 'Payment received. Your visit is confirmed.' : 'Nothing left to pay.');
      qc.invalidateQueries({ queryKey: QK.bookings });
    },
    onError: (e) => {
      toast(errorText(e), true);
      qc.invalidateQueries({ queryKey: QK.bookings });
    },
  });

  const salons = useMemo(() => new Map<number, Salon>((salonsQ.data ?? []).map((s) => [s.salonId, s])), [salonsQ.data]);
  const all = bookingsQ.data ?? [];
  const upcoming = all.filter(isUpcoming).sort((a, b) => bookingStart(a) - bookingStart(b));
  const past = all.filter((b) => !isUpcoming(b) && b.status !== 'CANCELLED');
  const cancelled = all.filter((b) => b.status === 'CANCELLED');
  const shown = tab === 'Past' ? past : tab === 'Cancelled' ? cancelled : upcoming;
  const waitlist = waitQ.data ?? []; // the server returns open spots only

  const cancel = useMutation({
    mutationFn: (b: Booking) => api.post(`/catalog/bookings/${encodeURIComponent(b.bookingId)}/status`, { status: 'CANCELLED' }),
    onSuccess: () => {
      toast('Visit cancelled');
      setCancelling(null);
      qc.invalidateQueries({ queryKey: QK.bookings });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const leave = useMutation({
    mutationFn: (w: WaitlistSpot) => api.post(`/catalog/waitlist/${w.id}/leave`, {}),
    onSuccess: () => {
      toast('You left the waitlist');
      qc.invalidateQueries({ queryKey: QK.waitlist });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const features = useFeatures(savedSalonId());
  const newBooking = () => navigate(bookLink({ salonId: savedSalonId() }));
  const counts: [Tab, number][] = [['Upcoming', upcoming.length], ['Past', past.length], ['Cancelled', cancelled.length]];

  return (
    <>
      <PageHeader
        eyebrow="Your visits"
        title="Bookings"
        actions={features.booking ? (
          <button className="btn btn-primary" onClick={newBooking}>
            <Plus size={18} /> Book
          </button>
        ) : undefined}
      />
      {!features.booking && <div style={{ marginBottom: 14 }}><Banner tone="info">{BOOKING_OFF_NOTE}</Banner></div>}
      <div className="chips" role="group" aria-label="Show" style={{ marginBottom: 14 }}>
        {counts.map(([t, n]) => (
          <button key={t} type="button" className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>
            {n > 0 ? `${t} (${n})` : t}
          </button>
        ))}
      </div>

      {tab === 'Upcoming' && waitlist.length > 0 && (
        <div className="stack" style={{ marginBottom: 12 }}>
          {waitlist.map((w) => (
            <WaitCard
              key={w.id}
              spot={w}
              busy={leave.isPending && leave.variables?.id === w.id}
              onLeave={() => leave.mutate(w)}
              onBook={features.booking ? () => navigate(bookLink({ serviceId: w.serviceId, salonId: w.salonId, date: w.date })) : undefined}
            />
          ))}
        </div>
      )}

      <Load q={bookingsQ}>
        {() =>
          shown.length === 0 ? (
            <Empty
              icon={<CalendarCheck size={40} />}
              title={tab === 'Upcoming' ? 'No upcoming visits' : 'Nothing here yet'}
              message={tab === 'Upcoming' ? (features.booking ? 'Pick a service and a time that suits you.' : BOOKING_OFF_NOTE) : undefined}
              action={
                tab === 'Upcoming' && features.booking ? (
                  <button className="btn btn-primary btn-sm" onClick={newBooking}>
                    Book a visit
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="stack">
              {shown.map((b) => (
                <BookingCard
                  key={b.bookingId}
                  booking={b}
                  salon={b.salonId != null ? salons.get(b.salonId) : undefined}
                  onCancel={() => setCancelling(b)}
                  onReschedule={features.booking ? () => navigate(bookLink({ serviceId: b.serviceId, packageId: oneVisitPackage(b), salonId: b.salonId, reschedule: b.bookingId })) : undefined}
                  onRate={features.reviews ? () => setRating(b) : undefined}
                  onBookAgain={features.booking ? () => navigate(bookLink({ serviceId: b.serviceId, packageId: oneVisitPackage(b), salonId: b.salonId })) : undefined}
                  onPay={() => payNow.mutate(b)}
                  paying={payNow.isPending && payNow.variables?.bookingId === b.bookingId}
                />
              ))}
            </div>
          )
        }
      </Load>

      <Confirm
        open={!!cancelling}
        title="Cancel this visit?"
        confirm="Cancel visit"
        danger
        busy={cancel.isPending}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel.mutate(cancelling)}
        message={cancelling ? `${cancelling.serviceName} on ${whenLabel(cancelling)}.` : undefined}
      >
        {cancelling?.lateCancelNow && (
          <div style={{ marginTop: 12 }}>
            <Banner tone="warn">
              This is less than {cancelling.cancelWindowHours ?? 24} hours before your visit, so it counts as a late cancellation under the
              salon's policy. Want to move it instead? Use Reschedule.
            </Banner>
          </div>
        )}
      </Confirm>

      <ReviewSheet booking={features.reviews ? rating : null} onClose={() => setRating(null)} />
    </>
  );
}

function WaitCard({ spot: w, busy, onLeave, onBook }: { spot: WaitlistSpot; busy: boolean; onLeave: () => void; onBook?: () => void }) {
  const offered = w.status === 'OFFERED' && !!w.offeredTime;
  return (
    <Card>
      <div className="row-top">
        {offered ? <CalendarPlus size={22} color="var(--ok)" aria-hidden="true" /> : <Hourglass size={22} color="var(--bronze)" aria-hidden="true" />}
        <div className="grow">
          <p className="bold">{w.serviceName}</p>
          <p className="small muted">{[w.date ? shortDate(w.date) : null, w.stylistName ?? 'Any stylist', w.salonName].filter(Boolean).join(' · ')}</p>
          <p className="small" style={{ marginTop: 4, color: offered ? 'var(--ok-text)' : 'var(--muted)' }}>
            {offered
              ? `A time opened up: ${time12(w.offeredTime)}. Book it before someone else does.`
              : "On the waitlist. We'll tell you if a time opens up."}
          </p>
        </div>
        <Pill tone={offered ? 'ok' : 'info'}>{offered ? 'Time open' : 'Waitlist'}</Pill>
      </div>
      <div className="row wrap end" style={{ marginTop: 10, gap: 8 }}>
        <button className="btn btn-text btn-sm" disabled={busy} onClick={onLeave}>
          Leave waitlist
        </button>
        {offered && onBook && (
          <button className="btn btn-primary btn-sm" onClick={onBook}>
            Book now
          </button>
        )}
      </div>
    </Card>
  );
}

/** "2:45 PM" from a server time (UTC without an offset). */
function holdUntil(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** The package id when this visit was a one-visit package (not a visit paid with a set of visits). */
const oneVisitPackage = (b: Booking) => (b.packageId != null && b.packagePurchaseId == null ? b.packageId : null);

function BookingCard({
  booking: b, salon, onCancel, onReschedule, onRate, onBookAgain, onPay, paying,
}: {
  booking: Booking; salon?: Salon; onCancel: () => void; onReschedule?: () => void; onRate?: () => void; onBookAgain?: () => void;
  onPay: () => void; paying: boolean;
}) {
  const upcoming = isUpcoming(b);
  const waiting = b.paymentStatus === 'PENDING' && b.status !== 'CANCELLED';
  const paidAmt = b.paidAmount ?? b.amountDue;
  const paidNote = b.paymentStatus === 'PAID' && paidAmt
    ? b.paymentMethod === 'CARD' && b.cashAmount
      ? `Paid ${usd(paidAmt)} (deposit online, the rest at the studio)`
      : `Paid ${usd(paidAmt)}${b.paymentMethod === 'CASH' ? ' at the studio' : paidAmt < b.price ? ' deposit' : ''}`
    : b.paymentStatus === 'AT_STUDIO' && b.status !== 'CANCELLED' ? 'Pay at the studio' : null;
  const tone = waiting ? 'warn' : b.paymentStatus === 'EXPIRED' && b.status === 'CANCELLED' ? 'danger' : toneFor(b.status);
  return (
    <Card>
      <div className="row-top">
        <DateBlock date={parseYmd(b.bookingDate)} dark={upcoming} />
        <div className="grow">
          <p className="bold">{b.serviceName}</p>
          {b.packageId != null && !b.packagePurchaseId && (
            <p className="tiny bold" style={{ color: 'var(--bronze)' }}>
              {b.packageName && b.packageName !== b.serviceName ? `Package · ${b.packageName}` : 'One-visit package'}
            </p>
          )}
          <p className="small muted">{[`${time12(b.startTime)} – ${time12(b.endTime)}`, b.stylistName].filter(Boolean).join(' · ')}</p>
          {b.salonName && <p className="tiny soft">{b.salonName}</p>}
          {paidNote && <p className="tiny" style={{ color: 'var(--ok-text)', fontWeight: 700, marginTop: 2 }}>{paidNote}</p>}
        </div>
        <div style={{ textAlign: 'right', display: 'grid', gap: 4, justifyItems: 'end' }}>
          {b.packagePurchaseId ? (
            <span style={{ display: 'grid', justifyItems: 'end', maxWidth: 150 }}>
              <span className="cl-price" style={{ color: 'var(--ok-text)' }}>Prepaid</span>
              {b.packageName && <span className="tiny muted" style={{ overflowWrap: 'anywhere' }}>{b.packageName}</span>}
            </span>
          ) : b.memberDiscountPercent ? (
            <span style={{ display: 'grid', justifyItems: 'end' }}>
              {b.listPrice != null && <span className="tiny bl-strike">{usd(b.listPrice)}</span>}
              <span className="cl-price">{usd(b.price)}</span>
              <span className="tiny bl-member-price">Member · {b.memberDiscountPercent}% off</span>
            </span>
          ) : (
            <span className="cl-price">{usd(b.price)}</span>
          )}
          <Pill tone={tone}>{statusLabel(b)}</Pill>
        </div>
      </div>
      {waiting && (
        <div className="banner warn" style={{ marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <CreditCard size={18} aria-hidden="true" />
          <span className="grow small" style={{ minWidth: 180 }}>
            Not confirmed yet. Pay {b.amountDue ? usd(b.amountDue) : 'now'} to keep this time
            {holdUntil(b.paymentExpiresAt) ? ` (held until ${holdUntil(b.paymentExpiresAt)})` : ''}.
          </span>
          <button className="btn btn-primary btn-sm" disabled={paying} onClick={onPay}>
            {paying ? 'Opening…' : 'Pay now'}
          </button>
        </div>
      )}
      <div className="row wrap end" style={{ marginTop: 10, gap: 6 }}>
        {upcoming && salon && (
          <a className="btn btn-text btn-sm" href={directionsUrl(salon)} target="_blank" rel="noreferrer">
            <Navigation size={16} /> Directions
          </a>
        )}
        {upcoming && b.status === 'CONFIRMED' && (
          <>
            {!waiting && onReschedule && (
              <button className="btn btn-text btn-sm" onClick={onReschedule}>
                Reschedule
              </button>
            )}
            <button className="btn btn-danger-text btn-sm" onClick={onCancel}>
              Cancel
            </button>
          </>
        )}
        {b.status === 'COMPLETED' && !b.reviewed && onRate && (
          <button className="btn btn-gold btn-sm" onClick={onRate}>
            <Star size={16} /> Rate visit
          </button>
        )}
        {!upcoming && onBookAgain && (
          <button className="btn btn-ghost btn-sm" onClick={onBookAgain}>
            Book again
          </button>
        )}
      </div>
    </Card>
  );
}

/** 1–5 stars and an optional note for a completed visit (one review per visit). */
export function ReviewSheet({ booking, onClose, onSaved }: { booking: Booking | null; onClose: () => void; onSaved?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const save = useMutation({
    mutationFn: (b: Booking) => api.post(`/catalog/bookings/${encodeURIComponent(b.bookingId)}/review`, { rating: stars, text: text.trim() }),
    onSuccess: (_d, b) => {
      toast('Thanks for your review');
      qc.invalidateQueries({ queryKey: QK.bookings });
      qc.invalidateQueries({ queryKey: ['client', 'reviews', b.serviceId] });
      qc.invalidateQueries({ queryKey: ['client', 'services'] });
      close();
      onSaved?.();
    },
    onError: (e) => toast(errorText(e), true),
  });
  function close() {
    setStars(0);
    setText('');
    onClose();
  }
  const b = booking;
  return (
    <Modal
      open={!!b}
      onClose={close}
      title={b ? `How was ${b.serviceName}?` : ''}
      actions={
        <>
          <button className="btn btn-ghost" onClick={close}>
            Not now
          </button>
          <button className="btn btn-primary" disabled={stars === 0 || save.isPending} onClick={() => b && save.mutate(b)}>
            {save.isPending ? 'Sending…' : 'Send review'}
          </button>
        </>
      }
    >
      {b && (
        <>
          <p className="small muted">{[b.stylistName, whenLabel(b)].filter(Boolean).join(' · ')}</p>
          <div className="cl-rate" role="group" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={n <= stars ? 'on' : ''}
                aria-label={`${n} star${n === 1 ? '' : 's'}`}
                aria-pressed={n === stars}
                onClick={() => setStars(n)}
              >
                <Star size={36} fill={n <= stars ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="review-text">
            Your review
          </label>
          <textarea
            id="review-text"
            className="textarea"
            maxLength={1000}
            placeholder="Tell others about your visit (optional)"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <p className="tiny soft" style={{ marginTop: 6 }}>
            Shown with your first name and last initial.
          </p>
        </>
      )}
    </Modal>
  );
}
