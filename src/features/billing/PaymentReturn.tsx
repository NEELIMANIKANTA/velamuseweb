import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Hourglass } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { shortDate, time12 } from '@/lib/format';
import { BrandMark } from '@/components/BrandMark';
import { money } from './shared';
import './billing.css';

interface BookingResult {
  bookingId: string;
  paymentStatus: string | null;
  paid: boolean;
  amount?: number | null;
  serviceName?: string;
  salonName?: string | null;
  date?: string;
  startTime?: string;
}
interface PackageResult {
  purchaseId: number;
  packageName?: string;
  status?: string;
  active: boolean;
  amount?: number | null;
}
interface SubResult {
  status: string;
  active: boolean;
  planName?: string;
}

interface CourseResult {
  courseId?: number;
  courseTitle?: string;
  status?: string;
  active?: boolean;
  amount?: number | null;
  forSchool?: boolean;
}

type State =
  | { kind: 'checking' }
  | { kind: 'paid'; booking?: BookingResult; sub?: SubResult; pkg?: PackageResult; course?: CourseResult }
  | { kind: 'waiting' }
  | { kind: 'failed'; message: string };

const AUTO_TRIES = 4;

/** Stripe sends people here after paying (public: phone app users may not be signed in in this browser). */
export default function PaymentReturn() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const kind = params.get('kind') === 'booking' ? 'booking' : params.get('kind') === 'package' ? 'package'
    : params.get('kind') === 'course' ? 'course' : 'subscription';
  const sessionId = params.get('session_id') ?? '';
  const ref = params.get('ref') ?? undefined;
  const [state, setState] = useState<State>({ kind: 'checking' });
  const tries = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  const check = useCallback(async () => {
    window.clearTimeout(timer.current);
    setState({ kind: 'checking' });
    if (!sessionId || ((kind === 'booking' || kind === 'package' || kind === 'course') && !ref)) {
      setState({ kind: 'failed', message: "This link is missing the payment details. If you paid, it will show in the app shortly." });
      return;
    }
    try {
      if (kind === 'booking') {
        const r = await api.post<BookingResult>('/public/payments/verify', { kind, sessionId, ref }, { auth: false });
        if (r.paid) {
          setState({ kind: 'paid', booking: r });
          qc.invalidateQueries({ queryKey: ['client'] });
          return;
        }
        if (r.paymentStatus === 'EXPIRED') {
          setState({ kind: 'failed', message: 'The time we held for you ran out before the payment finished, so the booking was released. Please book again.' });
          return;
        }
      } else if (kind === 'course') {
        const r = await api.post<CourseResult>('/public/payments/verify', { kind, sessionId, ref }, { auth: false });
        if (r.active) {
          setState({ kind: 'paid', course: r });
          qc.invalidateQueries({ queryKey: ['market'] });
          return;
        }
        if ((r.status ?? '').toUpperCase() === 'CANCELED') {
          setState({ kind: 'failed', message: 'This checkout expired before it was finished. No payment was taken.' });
          return;
        }
      } else if (kind === 'package') {
        const r = await api.post<PackageResult>('/public/payments/verify', { kind, sessionId, ref }, { auth: false });
        if (r.active) {
          setState({ kind: 'paid', pkg: r });
          qc.invalidateQueries({ queryKey: ['client'] });
          return;
        }
        if ((r.status ?? '').toLowerCase() === 'expired') {
          setState({ kind: 'failed', message: 'This checkout expired before it was finished. No payment was taken.' });
          return;
        }
      } else {
        // ref = the plan id: tells the server which Stripe account (Vela Muse or a studio) took the payment.
        const r = await api.post<SubResult>('/public/payments/verify', { kind, sessionId, ...(ref ? { ref } : {}) }, { auth: false });
        if (r.active) {
          setState({ kind: 'paid', sub: r });
          qc.invalidateQueries({ queryKey: ['billing'] });
          return;
        }
        if (r.status === 'expired') {
          setState({ kind: 'failed', message: 'This checkout expired before it was finished. No payment was taken.' });
          return;
        }
      }
      tries.current += 1;
      setState({ kind: 'waiting' });
      if (tries.current < AUTO_TRIES) timer.current = window.setTimeout(() => void check(), 3000);
    } catch (e) {
      setState({ kind: 'failed', message: errorText(e) });
    }
  }, [kind, sessionId, ref, qc]);

  useEffect(() => {
    void check();
    return () => window.clearTimeout(timer.current);
  }, [check]);

  const signedIn = !!user;
  // Clients buy memberships; stylists, managers and schools buy plans.
  const member = user?.activeRole === 'ROLE_CLIENT';
  const next = kind === 'course'
    ? { to: `/app/marketplace${state.kind === 'paid' && state.course?.courseId ? `/${state.course.courseId}` : ''}`, label: 'Open the course' }
    : kind === 'booking'
    ? { to: '/app/bookings', label: 'Go to my bookings' }
    : kind === 'package'
      ? { to: '/app/membership#packages', label: 'Go to my packages' }
    : member
      ? { to: '/app/membership', label: 'Go to my membership' }
      : { to: '/app/plan', label: 'Go to Your plan' };

  return (
    <main className="bl-return" id="main">
      <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
        <BrandMark size={36} />
        <span className="bold" style={{ letterSpacing: '.12em' }}>VELA MUSE</span>
      </div>
      <div className="card" aria-live="polite">
        {state.kind === 'checking' && (
          <>
            <span className="icon wait"><Hourglass size={30} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>Checking your payment…</h1>
            <p className="muted">This takes a few seconds.</p>
          </>
        )}
        {state.kind === 'paid' && state.booking && (
          <>
            <span className="icon ok"><CheckCircle2 size={32} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>Payment received — your booking is confirmed</h1>
            <dl>
              {state.booking.serviceName && (<><dt>Service</dt><dd>{state.booking.serviceName}</dd></>)}
              {state.booking.date && (<><dt>Date &amp; time</dt><dd>{shortDate(state.booking.date)}{state.booking.startTime ? ` · ${time12(state.booking.startTime)}` : ''}</dd></>)}
              {state.booking.salonName && (<><dt>Studio</dt><dd>{state.booking.salonName}</dd></>)}
              {state.booking.amount != null && (<><dt>Paid</dt><dd>{money(state.booking.amount)}</dd></>)}
            </dl>
          </>
        )}
        {state.kind === 'paid' && state.pkg && (
          <>
            <span className="icon ok"><CheckCircle2 size={32} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>Your package is ready</h1>
            <p className="muted">Book each visit from My packages or when you book a service. There's nothing more to pay for those visits.</p>
            <dl>
              {state.pkg.packageName && (<><dt>Package</dt><dd>{state.pkg.packageName}</dd></>)}
              {state.pkg.amount != null && (<><dt>Paid</dt><dd>{money(state.pkg.amount)}</dd></>)}
            </dl>
          </>
        )}
        {state.kind === 'paid' && state.course && (
          <>
            <span className="icon ok"><CheckCircle2 size={32} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>{state.course.forSchool ? 'The course is your school\'s now' : 'Your course is ready'}</h1>
            <p className="muted">
              {state.course.forSchool
                ? 'Everyone at your school can open it. Add it to your Academy to assign it to classes.'
                : 'Open it in the Marketplace and start with step 1.'}
            </p>
            <dl>
              {state.course.courseTitle && (<><dt>Course</dt><dd>{state.course.courseTitle}</dd></>)}
              {state.course.amount != null && (<><dt>Paid</dt><dd>{money(state.course.amount)}</dd></>)}
            </dl>
          </>
        )}
        {state.kind === 'paid' && state.sub && (
          <>
            <span className="icon ok"><CheckCircle2 size={32} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>{member ? "Welcome, you're a member" : 'Your plan is active'}</h1>
            <p className="muted">
              {member
                ? `${state.sub.planName ? `${state.sub.planName} is active. ` : ''}Your member perks apply the next time you book. Thank you!`
                : state.sub.planName ? `${state.sub.planName} is ready to use. Thank you!` : 'Thank you! Everything in your plan is ready to use.'}
            </p>
          </>
        )}
        {state.kind === 'waiting' && (
          <>
            <span className="icon wait"><Hourglass size={30} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>Still processing</h1>
            <p className="muted">
              Stripe hasn't confirmed the payment yet. This usually takes less than a minute.
              {tries.current < AUTO_TRIES ? ' Checking again…' : ''}
            </p>
            <button className="btn btn-primary" onClick={() => { tries.current = 0; void check(); }}>Check again</button>
          </>
        )}
        {state.kind === 'failed' && (
          <>
            <span className="icon bad"><AlertCircle size={30} aria-hidden="true" /></span>
            <h1 style={{ fontSize: 24 }}>We couldn't confirm this payment</h1>
            <p className="muted" style={{ overflowWrap: 'anywhere' }}>{state.message}</p>
            <button className="btn btn-ghost" onClick={() => { tries.current = 0; void check(); }}>Try again</button>
          </>
        )}
      </div>
      {state.kind !== 'checking' && (
        signedIn ? (
          <Link to={next.to} className="btn btn-primary btn-block">{next.label}</Link>
        ) : (
          <p className="small muted" style={{ textAlign: 'center' }}>You can close this page and return to the app.</p>
        )
      )}
    </main>
  );
}
