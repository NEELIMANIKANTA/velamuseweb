import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Lock, Save, Store } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { Card, Confirm, Empty, ErrorState, Field, PageHeader, Pill, Section, Segmented, Spinner, Switch, useToast } from '@/components/ui';
import { changesOf, draftFrom, KeyFields, ModePill, TestButton, WebhookInfo, type KeyDraft } from './KeyFields';
import { BQK, money } from './shared';
import type { BookingMode, DepositType, PlatformSettings, Studio, TestResult } from './types';

/** Admin "Payments": the platform's Stripe account (subscriptions) and each studio's own account (booking payments). */
export default function Payments() {
  const { user } = useAuth();
  const settings = useQuery({ queryKey: BQK.settings, queryFn: () => api.get<PlatformSettings>('/billing/settings'), enabled: hasRole(user, 'ROLE_ADMIN') });
  const studios = useQuery({ queryKey: BQK.studios, queryFn: () => api.get<Studio[]>('/billing/studios'), enabled: hasRole(user, 'ROLE_ADMIN') });
  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="Only admins can change payment settings." />;
  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Payments"
        sub="Stripe accounts for plans and for studio bookings."
        actions={<Link to="/app/plans" className="btn btn-ghost btn-sm">Plans & subscriptions</Link>}
      />
      <div className="stack-lg">
        <Section title="Your Stripe account (subscriptions)">
          {settings.isLoading ? <Spinner /> : settings.error ? (
            <ErrorState error={errorText(settings.error)} onRetry={() => settings.refetch()} />
          ) : settings.data && (
            <div className="stack-lg">
              <RequiredSwitch s={settings.data} />
              <PlatformCard s={settings.data} />
            </div>
          )}
        </Section>

        <Section title="Studio payments" count={studios.data?.length}>
          <p className="small muted" style={{ marginBottom: 12 }}>
            Each studio is paid into its own Stripe account. When a studio asks for payment, clients pay through Stripe when they book. Their time is
            held for 30 minutes while they pay, then freed.
          </p>
          {studios.isLoading ? <Spinner /> : studios.error ? (
            <ErrorState error={errorText(studios.error)} onRetry={() => studios.refetch()} />
          ) : (studios.data ?? []).length === 0 ? (
            <Empty icon={<Store size={36} />} title="No studios yet" message="Add a salon first." />
          ) : (
            <div className="stack-lg">
              {(studios.data ?? []).map((st) => (
                <StudioCard key={st.salonId} st={st} />
              ))}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

function RequiredSwitch({ s }: { s: PlatformSettings }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const save = useMutation({
    mutationFn: (on: boolean) => api.put<PlatformSettings>('/billing/settings', { subscriptionsRequired: on }),
    onSuccess: (d, on) => {
      qc.setQueryData(BQK.settings, d);
      qc.invalidateQueries({ queryKey: BQK.me });
      setAsk(false);
      toast(on ? 'Subscriptions are now required.' : 'Subscriptions are no longer required.');
    },
    onError: (e) => {
      setAsk(false);
      toast(errorText(e), true);
    },
  });
  const on = s.subscriptionsRequired;
  return (
    <Card>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <span className="bl-ico" aria-hidden="true"><Lock size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <p className="bold">Subscriptions required</p>
            <Pill tone={on ? 'ok' : 'neutral'}>{on ? 'On' : 'Off'}</Pill>
          </div>
          <p className="small muted" style={{ marginTop: 4 }}>
            When on, stylists, managers and students need an active plan (their own or their school's) to start new consultations, run AI analysis and
            submit practice. Clients and admins never need a plan. Work already saved isn't affected.
          </p>
          {!s.hasSecretKey && !on && <p className="tiny muted" style={{ marginTop: 6 }}>Add your Stripe secret key below before turning this on.</p>}
        </div>
        <Switch
          label="Subscriptions required"
          checked={on}
          disabled={save.isPending}
          onChange={(v) => (v ? setAsk(true) : save.mutate(false))}
        />
      </div>
      <Confirm
        open={ask}
        title="Require subscriptions?"
        confirm="Turn on"
        busy={save.isPending}
        onClose={() => setAsk(false)}
        onConfirm={() => save.mutate(true)}
        message="Stylists and students without an active plan won't be able to start new consultations, run AI analysis or submit practice until they have one."
      />
    </Card>
  );
}

function PlatformCard({ s }: { s: PlatformSettings }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<KeyDraft>(() => draftFrom(s));
  const [currency, setCurrency] = useState(s.currency.toUpperCase());
  const [grace, setGrace] = useState(String(s.graceDays));
  const [test, setTest] = useState<TestResult | null>(null);

  useEffect(() => {
    setDraft(draftFrom(s));
    setCurrency(s.currency.toUpperCase());
    setGrace(String(s.graceDays));
    // Reset the form only when the saved values change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.updatedAt, s.hasSecretKey, s.hasWebhookSecret, s.publishableKey, s.currency, s.graceDays]);

  const save = useMutation({
    mutationFn: () => {
      const g = Number(grace);
      return api.put<PlatformSettings>('/billing/settings', {
        ...changesOf(draft, s),
        currency: currency.trim().toLowerCase(),
        graceDays: Number.isFinite(g) ? Math.round(g) : s.graceDays,
      });
    },
    onSuccess: (d) => {
      qc.setQueryData(BQK.settings, d);
      qc.invalidateQueries({ queryKey: BQK.me });
      qc.invalidateQueries({ queryKey: ['billing', 'plans'] });
      setTest(null);
      toast('Payment settings saved.');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const testIt = useMutation({
    mutationFn: () => api.post<TestResult>('/billing/settings/test'),
    onMutate: () => setTest(null),
    onSuccess: (d) => setTest(d),
    onError: (e) => setTest({ success: false, message: errorText(e) }),
  });

  return (
    <Card>
      <div className="bl-head" style={{ marginBottom: 16 }}>
        <span className="bl-ico" aria-hidden="true"><CreditCard size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <p className="bold">Stripe account for plans</p>
            <ModePill mode={s.mode} />
          </div>
          <p className="small muted">Stylists and schools pay for their plans into this account. Find the keys in Stripe under Developers → API keys.</p>
        </div>
      </div>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <KeyFields idPrefix="pf" keys={s} draft={draft} onChange={setDraft} />
          <div className="bl-two">
            <Field label="Currency" htmlFor="pf-cur" hint="3 letters, e.g. USD">
              <input id="pf-cur" className="input" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
            </Field>
            <Field label="Grace period (days)" htmlFor="pf-grace" hint="Access kept after a failed payment">
              <input id="pf-grace" className="input" type="number" min={0} max={30} inputMode="numeric" value={grace} onChange={(e) => setGrace(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="stack-lg">
          <WebhookInfo keys={s} />
          <TestButton busy={testIt.isPending} onTest={() => testIt.mutate()} result={test} />
        </div>
      </div>
      <div className="row end" style={{ marginTop: 18 }}>
        <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
          <Save size={17} /> {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Card>
  );
}

const MODES: { value: BookingMode; label: string }[] = [
  { value: 'NONE', label: 'No payment' },
  { value: 'DEPOSIT', label: 'Deposit' },
  { value: 'FULL', label: 'Full price' },
];
const DEPOSIT_TYPES: { value: DepositType; label: string }[] = [
  { value: 'FIXED', label: 'Fixed amount ($)' },
  { value: 'PERCENT', label: 'Percent (%)' },
];

function StudioCard({ st }: { st: Studio }) {
  const qc = useQueryClient();
  const toast = useToast();
  const id = `st${st.salonId}`;
  const [draft, setDraft] = useState<KeyDraft>(() => draftFrom(st));
  const [mode, setMode] = useState<BookingMode>(st.bookingMode);
  const [depType, setDepType] = useState<DepositType>(st.depositType);
  const [depValue, setDepValue] = useState(st.depositValue != null ? String(st.depositValue) : '');
  const [cash, setCash] = useState(st.allowCash !== false);
  const [test, setTest] = useState<TestResult | null>(null);

  useEffect(() => {
    setDraft(draftFrom(st));
    setMode(st.bookingMode);
    setDepType(st.depositType);
    setDepValue(st.depositValue != null ? String(st.depositValue) : '');
    setCash(st.allowCash !== false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.updatedAt, st.hasSecretKey, st.hasWebhookSecret, st.publishableKey, st.bookingMode, st.depositType, st.depositValue, st.allowCash]);

  const save = useMutation({
    mutationFn: () => {
      const v = Number(depValue);
      return api.put<Studio>(`/billing/studios/${st.salonId}`, {
        ...changesOf(draft, st),
        bookingMode: mode,
        depositType: depType,
        allowCash: cash,
        ...(mode === 'DEPOSIT' && depValue.trim() && Number.isFinite(v) ? { depositValue: v } : {}),
      });
    },
    onSuccess: (d) => {
      qc.setQueryData<Studio[]>(BQK.studios, (old) => (old ?? []).map((x) => (x.salonId === d.salonId ? d : x)));
      setTest(null);
      toast(`${st.salonName}: payments saved.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const testIt = useMutation({
    mutationFn: () => api.post<TestResult>(`/billing/studios/${st.salonId}/test`),
    onMutate: () => setTest(null),
    onSuccess: (d) => setTest(d),
    onError: (e) => setTest({ success: false, message: errorText(e) }),
  });

  const v = Number(depValue);
  const example = mode === 'FULL' ? 'Clients pay the full price when they book.'
    : mode === 'DEPOSIT' && v > 0
      ? `For an $80 service, clients pay ${money(depType === 'PERCENT' ? Math.round(80 * v) / 100 : Math.min(80, v))} when they book and the rest at the studio.`
      : mode === 'NONE' ? 'Clients book without paying online.' : 'Enter the deposit.';

  return (
    <Card>
      <div className="bl-head" style={{ marginBottom: 16 }}>
        <span className="bl-ico" aria-hidden="true"><Store size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <h3 className="bold" style={{ fontSize: 16, margin: 0 }}>{st.salonName}</h3>
            <ModePill mode={st.mode} />
            {st.bookingMode !== 'NONE' && <Pill tone="ok">{st.bookingMode === 'FULL' ? 'Full price at booking' : 'Deposit at booking'}</Pill>}
          </div>
          <p className="small muted">This studio's own Stripe account.</p>
        </div>
      </div>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <KeyFields idPrefix={id} keys={st} draft={draft} onChange={setDraft} />
          <TestButton busy={testIt.isPending} onTest={() => testIt.mutate()} result={test} />
        </div>
        <div className="stack-lg">
          <div className="stack" style={{ gap: 8 }}>
            <p className="label" id={`${id}-mode`}>At booking, clients pay</p>
            <Segmented<BookingMode> label="At booking, clients pay" value={mode} onChange={setMode} options={MODES} />
            {mode === 'DEPOSIT' && (
              <div className="stack" style={{ gap: 8, marginTop: 6 }}>
                <Segmented<DepositType> label="Deposit type" value={depType} onChange={setDepType} options={DEPOSIT_TYPES} />
                <Field label={depType === 'PERCENT' ? 'Deposit (% of the price)' : 'Deposit ($)'} htmlFor={`${id}-dep`}>
                  <input
                    id={`${id}-dep`}
                    className="input"
                    type="number"
                    min={0}
                    max={depType === 'PERCENT' ? 100 : undefined}
                    step={depType === 'PERCENT' ? 1 : 0.01}
                    inputMode="decimal"
                    value={depValue}
                    onChange={(e) => setDepValue(e.target.value)}
                  />
                </Field>
              </div>
            )}
            <p className="tiny muted">{example}</p>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row between" style={{ gap: 12 }}>
              <span className="bold">Clients may pay cash at the studio</span>
              <Switch checked={cash} onChange={setCash} label="Clients may pay cash at the studio" />
            </div>
            <p className="tiny muted">
              {cash
                ? mode === 'NONE' ? 'Clients pay at the studio, in cash or by card at the desk.' : 'When booking, clients choose: pay online now, or pay at the studio. Staff record cash with Mark paid in cash.'
                : mode === 'NONE' ? 'Clients pay at the studio.' : 'Clients must pay online to book.'}
            </p>
          </div>
          <WebhookInfo keys={st} />
        </div>
      </div>
      <div className="row end" style={{ marginTop: 18 }}>
        <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()} aria-label={`Save ${st.salonName}`}>
          <Save size={17} /> <span className="btn-label">{save.isPending ? 'Saving…' : `Save ${st.salonName}`}</span>
        </button>
      </div>
    </Card>
  );
}
