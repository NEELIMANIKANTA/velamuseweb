import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { CalendarCheck, CreditCard, Lock, Ticket } from 'lucide-react';
import { ApiError, api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BOOKING_OFF_NOTE, useFeatures } from '@/lib/features';
import { usd } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Spinner, useToast } from '@/components/ui';
import { BackLink, bookLink, savedSalonId } from '@/features/client/shared';
import { PackageInfo, isOneVisit, kindLabel, useMyPackages, usePackage } from './shared';

export const NO_CARD_NOTE = "This studio doesn't take card payments online yet. Ask the studio and they can add it for you.";

/** /app/packages/:id — one package for a signed-in client: what's in it, the price, Book (one visit) or Buy (set of visits). */
export default function PackageDetail() {
  const { id } = useParams();
  const pkgId = Number(id) > 0 ? Number(id) : null;
  const navigate = useNavigate();
  const toast = useToast();
  const features = useFeatures(savedSalonId());
  const { user } = useAuth();
  const client = user?.activeRole === 'ROLE_CLIENT';
  const q = usePackage(pkgId);
  const mine = useMyPackages(client);
  const [redirecting, setRedirecting] = useState(false);

  const buy = useMutation({
    mutationFn: () => api.post<{ url: string; purchaseId: number }>(`/packages/${pkgId}/buy`),
    onSuccess: (d) => {
      setRedirecting(true);
      window.location.assign(d.url);
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (pkgId == null) return <Empty title="Package not found" />;
  if (q.isLoading) return <Spinner />;
  if (q.error instanceof ApiError && q.error.status >= 400 && q.error.status < 500) {
    return (
      <>
        <BackLink to="/app/home" />
        <Empty icon={<Ticket size={40} />} title="This package isn't available" message="The studio may have stopped offering it. Packages you already have are under Membership." />
      </>
    );
  }
  if (q.error) return <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />;
  const p = q.data;
  if (!p) return <Empty title="Package not found" />;

  const one = isOneVisit(p);
  const held = (mine.data ?? []).filter((m) => m.packageId === p.id && m.status === 'ACTIVE');
  const left = held.reduce((s, m) => s + m.visitsLeft, 0);
  const canAct = p.available !== false && p.active !== false;

  return (
    <div style={{ maxWidth: 1000 }}>
      <BackLink to="/app/home" />
      <header className="page-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow">Package · {kindLabel(p)}</p>
          <h1 style={{ overflowWrap: 'anywhere' }}>{p.name}</h1>
        </div>
      </header>
      <div className="pk-detail">
        <PackageInfo p={p} />
        <div className="pk-aside">
          {held.length > 0 && (
            <Banner tone="ok">
              <span>
                You have this package: <b>{left} visit{left === 1 ? '' : 's'} left</b>.{' '}
                <Link to="/app/membership#packages" className="bold" style={{ color: 'inherit' }}>See my packages</Link>
              </span>
            </Banner>
          )}
          <Card>
            <div className="stack" style={{ gap: 10 }}>
              <p className="row between">
                <span className="bold">{one ? 'One visit' : kindLabel(p)}</span>
                <span className="cl-price" style={{ fontSize: 24 }}>{usd(p.price)}</span>
              </p>
              {one ? (
                features.booking ? (
                  <button
                    className="btn btn-primary btn-block"
                    disabled={!canAct}
                    onClick={() => navigate(bookLink({ packageId: p.id, salonId: p.salonId ?? savedSalonId() }))}
                  >
                    <CalendarCheck size={18} /> Book this package
                  </button>
                ) : (
                  <p className="small muted">{BOOKING_OFF_NOTE}</p>
                )
              ) : (
                <>
                  <button className="btn btn-primary btn-block" disabled={!canAct || !p.canBuyOnline || buy.isPending || redirecting} onClick={() => buy.mutate()}>
                    <CreditCard size={18} /> {buy.isPending || redirecting ? 'Taking you to secure payment…' : `Buy · ${usd(p.price)}`}
                  </button>
                  {!p.canBuyOnline && <p className="small muted">{NO_CARD_NOTE}</p>}
                  {p.canBuyOnline && (
                    <p className="tiny muted row" style={{ gap: 6 }}><Lock size={13} aria-hidden="true" /> Paid securely through Stripe. Then book each visit for free.</p>
                  )}
                </>
              )}
              {one && <p className="tiny muted">You pay the package price for the whole visit. Member discounts don't apply to packages.</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
