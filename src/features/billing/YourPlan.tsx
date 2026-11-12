import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Check, CreditCard, ExternalLink, GraduationCap, School, Sparkles } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Section, Spinner, useToast, type Tone } from '@/components/ui';
import { money, priceLabel, subStatus, useBillingMe } from './shared';
import type { BillingMe, Plan, Sub } from './types';

const go = (url: string) => window.location.assign(url);

/** "Your plan" for stylists, managers and students: status, choosing a plan, and managing billing. */
export default function YourPlan() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const me = useBillingMe();

  useEffect(() => {
    if (params.get('checkout') === 'canceled') {
      toast('No problem. You can choose a plan any time.');
      const next = new URLSearchParams(params);
      next.delete('checkout');
      setParams(next, { replace: true });
    }
  }, [params, setParams, toast]);

  const role = user?.activeRole;
  const student = role === 'ROLE_STUDENT';
  return (
    <div style={{ maxWidth: 980 }}>
      <PageHeader eyebrow="Billing" title="Your plan" sub={student ? "Your school's plan covers your lessons, practice and consultations." : 'What your plan covers and how you pay for it.'} />
      {me.isLoading ? <Spinner /> : me.error ? (
        <ErrorState error={errorText(me.error)} onRetry={() => me.refetch()} />
      ) : me.data && (
        me.data.exempt ? (
          <Empty icon={<Sparkles size={40} />} title="You don't need a plan" message={role === 'ROLE_ADMIN' ? 'Admins manage plans under Plans & subscriptions.' : 'Clients never need a plan.'} />
        ) : (
          <div className="stack-lg">
            {!me.data.required && (
              <Banner tone="info">
                <span>Plans aren't required yet, so you can use everything as usual.{student ? '' : ' You can still choose a plan now.'}</span>
              </Banner>
            )}
            {student ? <StudentStatus me={me.data} /> : <StaffPlan me={me.data} />}
            {me.data.canManageSchool && !student && <SchoolPlan me={me.data} />}
          </div>
        )
      )}
    </div>
  );
}

function usePortal() {
  const toast = useToast();
  return useMutation({
    mutationFn: (salonId?: number | null) => api.post<{ url: string }>('/billing/portal', salonId ? { salonId } : {}),
    onSuccess: (d) => go(d.url),
    onError: (e) => toast(errorText(e), true),
  });
}

function useCheckout() {
  const toast = useToast();
  return useMutation({
    mutationFn: (body: { planId: number; seats?: number; salonId?: number | null }) => api.post<{ url: string; sessionId: string }>('/billing/checkout', body),
    onSuccess: (d) => go(d.url),
    onError: (e) => toast(errorText(e), true),
  });
}

function StatusCard({ icon, title, sub, pill, children }: { icon: React.ReactNode; title: string; sub: string; pill?: { label: string; tone: Tone }; children?: React.ReactNode }) {
  return (
    <Card>
      <div className="bl-status">
        <span className="bl-ico" aria-hidden="true">{icon}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <p className="big">{title}</p>
            {pill && <Pill tone={pill.tone}>{pill.label}</Pill>}
          </div>
          <p className="small muted" style={{ marginTop: 2 }}>{sub}</p>
        </div>
        {children && <div className="row wrap" style={{ gap: 8 }}>{children}</div>}
      </div>
    </Card>
  );
}

function StaffPlan({ me }: { me: BillingMe }) {
  const portal = usePortal();
  const checkout = useCheckout();
  const own = me.individual;
  const school = me.school;

  let status: React.ReactNode;
  if (own) {
    const st = subStatus(own);
    status = (
      <StatusCard icon={<CreditCard size={20} />} title={own.planName} sub={st.line} pill={{ label: st.label, tone: st.tone }}>
        {own.canManageBilling && (
          <button className="btn btn-ghost btn-sm" disabled={portal.isPending} onClick={() => portal.mutate(null)}>
            <ExternalLink size={15} /> {portal.isPending ? 'Opening…' : 'Manage billing'}
          </button>
        )}
      </StatusCard>
    );
  } else if (school) {
    const st = subStatus(school);
    status = (
      <StatusCard
        icon={<School size={20} />}
        title={`Covered by ${school.salonName ?? 'your school'}`}
        sub={`Your school's ${school.planName} plan covers you. ${st.line}`}
        pill={{ label: st.label, tone: st.tone }}
      />
    );
  } else {
    status = (
      <StatusCard
        icon={<CreditCard size={20} />}
        title="No plan"
        sub={me.required ? "You'll need a plan to start new consultations and run AI analysis." : "You don't have a plan yet."}
        pill={{ label: 'No plan', tone: me.required ? 'warn' : 'neutral' }}
      />
    );
  }

  return (
    <>
      {status}
      {!own && (
        <Section title="Choose a plan">
          {school && <p className="small muted" style={{ marginBottom: 10 }}>You're covered by your school's plan, so you don't need your own.</p>}
          {!me.paymentsReady && (
            <div style={{ marginBottom: 12 }}>
              <Banner tone="warn"><span>Payments aren't set up yet, so plans can't be bought right now. Please ask your admin.</span></Banner>
            </div>
          )}
          {me.plans.length === 0 ? (
            <Empty title="No plans to choose yet" message="Your admin hasn't added any plans." />
          ) : (
            <div className="bl-grid">
              {me.plans.map((p) => (
                <PlanOffer
                  key={p.id}
                  p={p}
                  busy={checkout.isPending && checkout.variables?.planId === p.id}
                  disabled={!me.paymentsReady || checkout.isPending}
                  onChoose={() => checkout.mutate({ planId: p.id })}
                />
              ))}
            </div>
          )}
          {checkout.isPending && <p className="small muted" style={{ marginTop: 10 }} role="status">Taking you to secure payment…</p>}
        </Section>
      )}
    </>
  );
}

function PlanOffer({ p, busy, disabled, onChoose, action = 'Choose plan', children }: {
  p: Plan; busy: boolean; disabled: boolean; onChoose: () => void; action?: string; children?: React.ReactNode;
}) {
  return (
    <Card className="bl-plan">
      <div className="row between wrap" style={{ gap: 8 }}>
        <h3 style={{ fontSize: 18, margin: 0 }}>{p.name}</h3>
        {p.trialDays > 0 && <Pill tone="info">{p.trialDays}-day free trial</Pill>}
      </div>
      <p className="price">{priceLabel(p)}</p>
      {p.description && <p className="small muted">{p.description}</p>}
      <ul className="bl-feats" aria-label={`${p.name} includes`}>
        {p.featureLabels.map((f) => (
          <li key={f}><Check size={16} aria-hidden="true" /> {f}</li>
        ))}
      </ul>
      {children}
      <div className="acts">
        <button className="btn btn-primary btn-block" disabled={disabled} onClick={onChoose}>
          {busy ? 'Opening payment…' : action}
        </button>
      </div>
    </Card>
  );
}

function seatsLine(s: Sub, used?: number): string {
  if (s.seats) return `${used ?? '?'} of ${s.seats} seats used`;
  return used != null ? `${used} people covered` : '';
}

function SchoolPlan({ me }: { me: BillingMe }) {
  const portal = usePortal();
  const checkout = useCheckout();
  const school = me.school;
  const [seats, setSeats] = useState<Record<number, string>>({});
  const used = me.seatsUsed;

  return (
    <Section title="School plan">
      <p className="small muted" style={{ marginBottom: 12 }}>
        A school plan covers everyone at your school: instructors (stylists and managers) and students.
      </p>
      {school ? (
        <StatusCard
          icon={<School size={20} />}
          title={school.planName}
          sub={[subStatus(school).line, seatsLine(school, used)].filter(Boolean).join(' ')}
          pill={{ label: subStatus(school).label, tone: subStatus(school).tone }}
        >
          {school.canManageBilling && (
            <button className="btn btn-ghost btn-sm" disabled={portal.isPending} onClick={() => portal.mutate(school.salonId ?? me.salonId)}>
              <ExternalLink size={15} /> {portal.isPending ? 'Opening…' : 'Manage billing'}
            </button>
          )}
        </StatusCard>
      ) : (
        <>
          <StatusCard
            icon={<School size={20} />}
            title="No school plan"
            sub={`${used ?? 0} ${used === 1 ? 'person' : 'people'} at your school would be covered.`}
            pill={{ label: 'No plan', tone: me.required ? 'warn' : 'neutral' }}
          />
          {!me.paymentsReady && (
            <div style={{ marginTop: 12 }}>
              <Banner tone="warn"><span>Payments aren't set up yet, so plans can't be bought right now. Please ask your admin.</span></Banner>
            </div>
          )}
          {me.schoolPlans.length === 0 ? (
            <p className="small muted" style={{ marginTop: 12 }}>Your admin hasn't added any school plans yet.</p>
          ) : (
            <div className="bl-grid" style={{ marginTop: 14 }}>
              {me.schoolPlans.map((p) => {
                const perSeat = p.seatPricing === 'PER_SEAT';
                const raw = seats[p.id] ?? String(Math.max(1, used ?? 1));
                const n = Math.max(1, Math.floor(Number(raw) || 0));
                return (
                  <PlanOffer
                    key={p.id}
                    p={p}
                    action={perSeat ? `Buy ${n} seat${n === 1 ? '' : 's'} · ${money(p.price * n, p.currency)}` : 'Buy school plan'}
                    busy={checkout.isPending && checkout.variables?.planId === p.id}
                    disabled={!me.paymentsReady || checkout.isPending || (perSeat && !(Number(raw) >= 1))}
                    onChoose={() => checkout.mutate({ planId: p.id, salonId: me.salonId, ...(perSeat ? { seats: n } : {}) })}
                  >
                    {perSeat ? (
                      <Field label="Seats" htmlFor={`seats-${p.id}`} hint={`${used ?? 0} people at your school now`}>
                        <input
                          id={`seats-${p.id}`}
                          className="input"
                          type="number"
                          min={1}
                          max={5000}
                          inputMode="numeric"
                          value={raw}
                          onChange={(e) => setSeats((s) => ({ ...s, [p.id]: e.target.value }))}
                        />
                      </Field>
                    ) : (
                      <p className="small muted">{p.seatLimit ? `Covers up to ${p.seatLimit} people.` : 'Covers everyone at your school.'}</p>
                    )}
                  </PlanOffer>
                );
              })}
            </div>
          )}
          {checkout.isPending && <p className="small muted" style={{ marginTop: 10 }} role="status">Taking you to secure payment…</p>}
        </>
      )}
    </Section>
  );
}

function StudentStatus({ me }: { me: BillingMe }) {
  const school = me.school;
  if (!school) {
    return (
      <StatusCard
        icon={<GraduationCap size={20} />}
        title="No school plan"
        sub={me.required
          ? "Your school doesn't have an active plan, so you can't submit practice or start new consultations. Please ask your school."
          : "Your school doesn't have a plan yet. You don't need one right now."}
        pill={{ label: 'No plan', tone: me.required ? 'warn' : 'neutral' }}
      />
    );
  }
  const st = subStatus(school);
  return (
    <StatusCard
      icon={<GraduationCap size={20} />}
      title={`${school.salonName ?? 'Your school'}: ${school.planName}`}
      sub={`Your school's plan covers you. ${st.line}`}
      pill={{ label: st.label, tone: st.tone }}
    />
  );
}
