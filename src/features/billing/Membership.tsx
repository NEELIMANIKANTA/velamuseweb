import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BadgePercent, ExternalLink, Store } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Banner, Card, Empty, ErrorState, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { MyPackageCard, NoPackagesYet, useMyPackages } from '@/features/packages/shared';
import { TickList, perksOf, priceLabel, sellerLabel, subStatus, useBillingMe } from './shared';
import type { MemberPerks, Plan, Sub } from './types';
import './billing.css';

const LIVE = new Set(['TRIALING', 'ACTIVE', 'PAST_DUE', 'MANUAL', 'INCOMPLETE', 'UNPAID', 'PAUSED']);
const go = (url: string) => window.location.assign(url);

/** Client "Membership": memberships they have (with perks) and ones they can join. */
export default function Membership() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const me = useBillingMe();
  const navigate = useNavigate();
  const location = useLocation();
  const pkgs = useMyPackages();
  const myPackages = [...(pkgs.data ?? [])].sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE'));

  // /app/membership#packages (from Home, a package page or after buying) scrolls to the packages.
  useEffect(() => {
    if (location.hash === '#packages' && pkgs.data && !me.isLoading) {
      window.requestAnimationFrame(() => document.getElementById('packages')?.scrollIntoView({ block: 'start' }));
    }
  }, [location.hash, pkgs.data, me.isLoading]);

  useEffect(() => {
    if (params.get('checkout') === 'canceled') {
      toast("No problem, you haven't joined. You can join any time.");
      const next = new URLSearchParams(params);
      next.delete('checkout');
      setParams(next, { replace: true });
    }
  }, [params, setParams, toast]);

  const portal = useMutation({
    mutationFn: (salonId: number | null) => api.post<{ url: string }>('/billing/portal/membership', { salonId }),
    onSuccess: (d) => go(d.url),
    onError: (e) => toast(errorText(e), true),
  });
  const checkout = useMutation({
    mutationFn: (planId: number) => api.post<{ url: string }>('/billing/checkout', { planId }),
    onSuccess: (d) => go(d.url),
    onError: (e) => toast(errorText(e), true),
  });

  const d = me.data;
  const mine = (d?.memberships ?? []).filter((s) => LIVE.has(s.status));
  const offered = [...(d?.clientPlans ?? []), ...(d?.studioPlans ?? [])];
  const plansById = new Map<number, Plan>(offered.map((p) => [p.id, p]));
  // One membership per seller: Vela Muse (salonId null) or each studio.
  const has = (salonId: number | null | undefined) => mine.some((s) => (s.accountSalonId ?? null) === (salonId ?? null));
  const joinable = offered.filter((p) => !has(p.salonId));

  return (
    <div style={{ maxWidth: 1080 }}>
      <PageHeader
        eyebrow="Your perks"
        title="Membership"
        sub="Memberships are optional. Members get perks like money off services or no deposit when booking. Your prepaid packages are here too."
      />
      {me.isLoading ? <Spinner /> : me.error ? (
        <ErrorState error={errorText(me.error)} onRetry={() => me.refetch()} />
      ) : d && (
        <div className="stack-lg">
          {mine.length > 0 && (
            <Section title="Your memberships" count={mine.length}>
              <div className="bl-grid">
                {mine.map((s) => (
                  <MemberCard
                    key={s.id}
                    s={s}
                    plan={plansById.get(s.planId)}
                    busy={portal.isPending && portal.variables === (s.accountSalonId ?? null)}
                    onManage={() => portal.mutate(s.accountSalonId ?? null)}
                  />
                ))}
              </div>
            </Section>
          )}

          {joinable.length > 0 ? (
            <Section title={mine.length ? 'More memberships' : 'Join a membership'}>
              {!d.paymentsReady && joinable.some((p) => p.salonId == null) && (
                <div style={{ marginBottom: 12 }}>
                  <Banner tone="warn"><span>Vela Muse memberships can't be joined online just yet. Please check back soon.</span></Banner>
                </div>
              )}
              <div className="bl-grid">
                {joinable.map((p) => {
                  const ready = p.salonId != null || d.paymentsReady;
                  const busy = checkout.isPending && checkout.variables === p.id;
                  return (
                    <Card key={p.id} className="bl-plan bl-member">
                      <div className="row between wrap" style={{ gap: 8 }}>
                        <h3 style={{ fontSize: 18, margin: 0, overflowWrap: 'anywhere' }}>{p.name}</h3>
                        {p.trialDays > 0 && <Pill tone="info">{p.trialDays}-day free trial</Pill>}
                      </div>
                      <p className="seller"><Store size={15} aria-hidden="true" /> {sellerLabel(p)}</p>
                      <p className="price">{priceLabel(p)}</p>
                      {p.description && <p className="small muted">{p.description}</p>}
                      <TickList items={perksOf(p)} label={`${p.name} perks`} />
                      <div className="acts">
                        <button className="btn btn-primary btn-block" disabled={!ready || checkout.isPending} onClick={() => checkout.mutate(p.id)}>
                          {busy ? 'Opening payment…' : ready ? (p.trialDays > 0 ? 'Start free trial' : 'Join') : 'Not open yet'}
                        </button>
                      </div>
                    </Card>
                  );
                })}
              </div>
              {checkout.isPending && <p className="small muted" style={{ marginTop: 10 }} role="status">Taking you to secure payment…</p>}
              <p className="tiny muted" style={{ marginTop: 10 }}>You can cancel any time from Manage billing. You keep your perks until the end of the period you paid for.</p>
            </Section>
          ) : mine.length === 0 ? (
            <Empty
              icon={<BadgePercent size={40} />}
              title="No memberships on offer yet"
              message="Your studio doesn't offer a membership right now. When one is available, you'll find it here."
            />
          ) : null}
        </div>
      )}

      <div id="packages" style={{ marginTop: 28, scrollMarginTop: 16 }}>
        <Section title="My packages" count={pkgs.data ? myPackages.length : undefined}>
          {pkgs.isLoading ? <Spinner /> : pkgs.error ? (
            <ErrorState error={errorText(pkgs.error)} onRetry={() => pkgs.refetch()} />
          ) : myPackages.length === 0 ? (
            <NoPackagesYet />
          ) : (
            <div className="pk-mine-grid">
              {myPackages.map((m) => (
                <MyPackageCard
                  key={m.id}
                  m={m}
                  onBook={(serviceId) => navigate(`/app/book?serviceId=${serviceId}${m.salonId != null ? `&salonId=${m.salonId}` : ''}`)}
                />
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

function MemberCard({ s, plan, busy, onManage }: { s: Sub; plan?: Plan; busy: boolean; onManage: () => void }) {
  const st = subStatus(s);
  // A hidden plan isn't in the offer lists: fall back to the perks the server applies at that studio.
  const fallback = useQuery({
    queryKey: ['billing', 'member-perks', s.accountSalonId ?? null],
    queryFn: () => api.get<MemberPerks>(`/billing/member-perks${s.accountSalonId != null ? `?salonId=${s.accountSalonId}` : ''}`),
    enabled: !plan,
    staleTime: 60_000,
  });
  const f = fallback.data;
  const perks = plan
    ? perksOf(plan)
    : f
      ? [
        f.discountPercent ? `${f.discountPercent}% off services` : '',
        f.waiveDeposit ? 'No deposit when booking' : '',
        f.bookAheadDays ? `Book ${f.bookAheadDays} extra days ahead` : '',
      ].filter(Boolean)
      : [];
  return (
    <Card className="bl-plan current bl-member">
      <div className="row between wrap" style={{ gap: 8 }}>
        <h3 style={{ fontSize: 18, margin: 0, overflowWrap: 'anywhere' }}>{s.planName}</h3>
        <Pill tone={st.tone}>{st.label}</Pill>
      </div>
      <p className="seller"><Store size={15} aria-hidden="true" /> {s.accountSalonName ?? (s.accountSalonId == null ? 'Vela Muse · all studios' : 'Your studio')}</p>
      {plan && !s.manual && <p className="price">{priceLabel(plan)}</p>}
      <p className="small">{st.line}</p>
      <TickList items={perks} label="Your perks" />
      {s.canManageBilling && (
        <div className="acts">
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onManage}>
            <ExternalLink size={15} /> {busy ? 'Opening…' : 'Manage billing'}
          </button>
        </div>
      )}
    </Card>
  );
}
