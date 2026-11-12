import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Gift, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/format';
import type { User } from '@/lib/types';
import { Avatar, Banner, Card, Chips, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Segmented, Spinner, Switch, useToast } from '@/components/ui';
import { AUDIENCE_LABEL, BQK, day, priceLabel, subStatus } from './shared';
import type { Audience, Interval, Plan, PlatformSettings, SalonBrief, SeatPricing, Sub } from './types';

/** Admin "Plans & subscriptions": the plans people can buy, and who has which plan. */
export default function Plans() {
  const { user } = useAuth();
  const admin = hasRole(user, 'ROLE_ADMIN');
  const plans = useQuery({ queryKey: BQK.plans, queryFn: () => api.get<Plan[]>('/billing/plans?all=true'), enabled: admin });
  const settings = useQuery({ queryKey: BQK.settings, queryFn: () => api.get<PlatformSettings>('/billing/settings'), enabled: admin });
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  if (!admin) return <Empty title="Admins only" message="Only admins can manage plans." />;
  const features = settings.data?.features ?? {};
  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Plans & subscriptions"
        sub="Individual plans are for one stylist. School plans cover a school's instructors and students."
        actions={
          <>
            <Link to="/app/payments" className="btn btn-ghost btn-sm">Payments</Link>
            <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')} disabled={!settings.data}>
              <Plus size={16} /> New plan
            </button>
          </>
        }
      />
      {settings.data && !settings.data.hasSecretKey && (
        <Banner tone="info">
          <span>
            Plans can be made now. People can buy them once your Stripe secret key is saved under <Link to="/app/payments">Payments</Link>.
          </span>
        </Banner>
      )}
      {settings.data && !settings.data.subscriptionsRequired && (
        <div style={{ marginTop: 10 }}>
          <Banner tone="info">
            <span>Plans aren't required yet. Turn on "Subscriptions required" under <Link to="/app/payments">Payments</Link> when you're ready.</span>
          </Banner>
        </div>
      )}

      <div className="stack-lg" style={{ marginTop: 16 }}>
        <Section title="Plans" count={plans.data?.length}>
          {plans.isLoading ? <Spinner /> : plans.error ? (
            <ErrorState error={errorText(plans.error)} onRetry={() => plans.refetch()} />
          ) : (plans.data ?? []).length === 0 ? (
            <Empty title="No plans yet" message="Create an Individual plan for stylists and a School plan for schools." action={
              <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')} disabled={!settings.data}><Plus size={16} /> New plan</button>
            } />
          ) : (
            <div className="bl-grid">
              {(plans.data ?? []).map((p) => (
                <PlanCard key={p.id} p={p} onEdit={() => setEditing(p)} />
              ))}
            </div>
          )}
        </Section>

        <Subscriptions plans={plans.data ?? []} />
      </div>

      {editing && <PlanEditor plan={editing === 'new' ? null : editing} features={features} currency={settings.data?.currency ?? 'usd'} onClose={() => setEditing(null)} />}
    </>
  );
}

function PlanCard({ p, onEdit }: { p: Plan; onEdit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['billing', 'plans'] });
    qc.invalidateQueries({ queryKey: BQK.me });
  };
  const toggle = useMutation({
    mutationFn: () => api.put<Plan>(`/billing/plans/${p.id}`, planBody(p, { active: !p.active })),
    onSuccess: (d) => {
      refresh();
      toast(d.active ? `${p.name} is showing again.` : `${p.name} is hidden. People who have it keep it.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: () => api.del<{ deleted: boolean; message: string }>(`/billing/plans/${p.id}`),
    onSuccess: (d) => {
      setDeleting(false);
      refresh();
      toast(d?.message || 'Plan deleted.');
    },
    onError: (e) => {
      setDeleting(false);
      toast(errorText(e), true);
    },
  });
  return (
    <Card className="bl-plan">
      <div className="row between wrap" style={{ gap: 8, alignItems: 'flex-start' }}>
        <h3 style={{ fontSize: 18, margin: 0 }}>{p.name}</h3>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone={p.audience === 'SCHOOL' ? 'info' : 'dark'}>{AUDIENCE_LABEL[p.audience]}</Pill>
          {!p.active && <Pill tone="neutral">Hidden</Pill>}
          {!p.syncedToStripe && <Pill tone="warn">Not yet in Stripe</Pill>}
        </div>
      </div>
      <p className="price">{priceLabel(p)}</p>
      <p className="small muted">
        {[
          p.trialDays > 0 ? `${p.trialDays}-day free trial` : 'No free trial',
          p.audience === 'SCHOOL' ? (p.seatPricing === 'PER_SEAT' ? 'Priced per seat' : p.seatLimit ? `Up to ${p.seatLimit} seats` : 'Unlimited seats') : null,
        ].filter(Boolean).join(' · ')}
      </p>
      {p.description && <p className="small">{p.description}</p>}
      <ul className="bl-feats" aria-label="Includes">
        {p.featureLabels.map((f) => (
          <li key={f}><Check size={16} aria-hidden="true" /> {f}</li>
        ))}
      </ul>
      <div className="acts">
        <button className="btn btn-ghost btn-sm" onClick={onEdit}><Pencil size={15} /> Edit</button>
        <button className="btn btn-text btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
          {p.active ? <><EyeOff size={15} /> Hide</> : <><Eye size={15} /> Show</>}
        </button>
        <button className="btn btn-danger-text btn-sm" onClick={() => setDeleting(true)}><Trash2 size={15} /> Delete</button>
      </div>
      <Confirm
        open={deleting}
        title={`Delete ${p.name}?`}
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => del.mutate()}
        message="If anyone has this plan, it's hidden instead so they keep it. Otherwise it's deleted for good."
      />
    </Card>
  );
}

function planBody(p: Plan, over: Partial<Plan> = {}) {
  const x = { ...p, ...over };
  return {
    name: x.name, description: x.description ?? null, audience: x.audience, price: x.price, currency: x.currency, interval: x.interval,
    trialDays: x.trialDays, seatPricing: x.seatPricing, seatLimit: x.seatLimit, features: x.features, active: x.active, sortOrder: x.sortOrder,
  };
}

function PlanEditor({ plan, features, currency, onClose }: { plan: Plan | null; features: Record<string, string>; currency: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [audience, setAudience] = useState<Audience>(plan?.audience ?? 'INDIVIDUAL');
  const [price, setPrice] = useState(plan ? String(plan.price) : '');
  const [interval, setInterval] = useState<Interval>(plan?.interval ?? 'MONTH');
  const [trial, setTrial] = useState(plan ? String(plan.trialDays || 0) : '0');
  const [seatPricing, setSeatPricing] = useState<SeatPricing>(plan?.seatPricing ?? 'FLAT');
  const [seatLimit, setSeatLimit] = useState(plan?.seatLimit != null ? String(plan.seatLimit) : '');
  const [feats, setFeats] = useState<string[]>(plan?.features ?? Object.keys(features));
  const [active, setActive] = useState(plan?.active ?? true);
  const [sortOrder, setSortOrder] = useState(plan ? String(plan.sortOrder) : '100');
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        description: description.trim() || null,
        audience,
        price: Number(price),
        currency: plan?.currency ?? currency,
        interval,
        trialDays: Number(trial) || 0,
        seatPricing: audience === 'SCHOOL' ? seatPricing : null,
        seatLimit: audience === 'SCHOOL' && seatPricing === 'FLAT' && seatLimit.trim() ? Number(seatLimit) : null,
        features: feats,
        active,
        sortOrder: Number(sortOrder) || 100,
      };
      return plan ? api.put<Plan>(`/billing/plans/${plan.id}`, body) : api.post<Plan>('/billing/plans', body);
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['billing', 'plans'] });
      qc.invalidateQueries({ queryKey: BQK.me });
      toast(plan ? 'Plan saved.' : `${d.name} created.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const toggleFeat = (code: string, on: boolean) => setFeats((f) => (on ? [...f.filter((x) => x !== code), code] : f.filter((x) => x !== code)));
  const featList = Object.entries(features);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={plan ? `Edit ${plan.name}` : 'New plan'}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => { setError(null); save.mutate(); }}>
            {save.isPending ? 'Saving…' : plan ? 'Save plan' : 'Create plan'}
          </button>
        </>
      }
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); setError(null); save.mutate(); }}>
        <div className="stack" style={{ gap: 6 }}>
          <p className="label">Who is it for?</p>
          <Segmented<Audience>
            label="Who is it for"
            value={audience}
            onChange={setAudience}
            options={[{ value: 'INDIVIDUAL', label: 'Individual stylist' }, { value: 'SCHOOL', label: 'School' }]}
          />
          <p className="tiny muted">
            {audience === 'SCHOOL'
              ? "A school or salon pays once for its instructors (stylists and managers) and students."
              : 'One stylist or manager pays for themselves.'}
          </p>
        </div>
        <div className="bl-two">
          <Field label="Plan name" htmlFor="pl-name">
            <input id="pl-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={`Price (${(plan?.currency ?? currency).toUpperCase()})${audience === 'SCHOOL' && seatPricing === 'PER_SEAT' ? ' per seat' : ''}`} htmlFor="pl-price">
            <input id="pl-price" className="input" type="number" min={0} step={0.01} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
        </div>
        <Field label="Description (optional)" htmlFor="pl-desc">
          <textarea id="pl-desc" className="textarea" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="bl-two">
          <div className="stack" style={{ gap: 6 }}>
            <p className="label">Billed</p>
            <Segmented<Interval> label="Billed" value={interval} onChange={setInterval} options={[{ value: 'MONTH', label: 'Monthly' }, { value: 'YEAR', label: 'Yearly' }]} />
          </div>
          <Field label="Free trial (days)" htmlFor="pl-trial" hint="0 for no trial">
            <input id="pl-trial" className="input" type="number" min={0} max={365} inputMode="numeric" value={trial} onChange={(e) => setTrial(e.target.value)} />
          </Field>
        </div>
        {audience === 'SCHOOL' && (
          <div className="bl-two">
            <div className="stack" style={{ gap: 6 }}>
              <p className="label">Seat pricing</p>
              <Segmented<SeatPricing>
                label="Seat pricing"
                value={seatPricing}
                onChange={setSeatPricing}
                options={[{ value: 'FLAT', label: 'One price' }, { value: 'PER_SEAT', label: 'Per seat' }]}
              />
              <p className="tiny muted">{seatPricing === 'PER_SEAT' ? 'The school pays the price for each seat it buys.' : 'One price for the whole school.'}</p>
            </div>
            {seatPricing === 'FLAT' && (
              <Field label="Seat limit (optional)" htmlFor="pl-seats" hint="Most instructors and students it covers. Blank for no limit.">
                <input id="pl-seats" className="input" type="number" min={1} inputMode="numeric" value={seatLimit} onChange={(e) => setSeatLimit(e.target.value)} />
              </Field>
            )}
          </div>
        )}
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>Includes</legend>
          <div className="bl-checks">
            {featList.map(([code, label]) => (
              <label key={code} className="bl-check">
                <input type="checkbox" checked={feats.includes(code)} onChange={(e) => toggleFeat(code, e.target.checked)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="bl-two">
          <div className="row" style={{ gap: 10 }}>
            <Switch label="Show this plan to people" checked={active} onChange={setActive} />
            <span className="small">{active ? 'Shown to people' : 'Hidden'}</span>
          </div>
          <Field label="Order" htmlFor="pl-order" hint="Lower numbers show first">
            <input id="pl-order" className="input" type="number" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </Field>
        </div>
        {error && <Banner tone="danger"><span>{error}</span></Banner>}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ subscriptions

type SubFilter = 'live' | 'all';
const LIVE = new Set(['TRIALING', 'ACTIVE', 'PAST_DUE', 'MANUAL', 'INCOMPLETE', 'UNPAID', 'PAUSED']);

function Subscriptions({ plans }: { plans: Plan[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const subs = useQuery({ queryKey: BQK.subs, queryFn: () => api.get<Sub[]>('/billing/subscriptions') });
  const [filter, setFilter] = useState<SubFilter>('live');
  const [giving, setGiving] = useState(false);
  const [ending, setEnding] = useState<Sub | null>(null);
  const end = useMutation({
    mutationFn: (s: Sub) => api.post<Sub>(`/billing/subscriptions/${s.id}/end`),
    onSuccess: () => {
      setEnding(null);
      qc.invalidateQueries({ queryKey: BQK.subs });
      qc.invalidateQueries({ queryKey: BQK.me });
      toast('Plan ended.');
    },
    onError: (e) => {
      setEnding(null);
      toast(errorText(e), true);
    },
  });
  const all = subs.data ?? [];
  const shown = filter === 'live' ? all.filter((s) => LIVE.has(s.status)) : all;

  return (
    <Section
      title="Subscriptions"
      count={subs.data ? shown.length : undefined}
      action={
        <button className="btn btn-ghost btn-sm" onClick={() => setGiving(true)} disabled={!plans.some((p) => p.active)}>
          <Gift size={16} /> Give a plan
        </button>
      }
    >
      <div style={{ marginBottom: 12 }}>
        <Chips<SubFilter> label="Show" value={filter} onChange={setFilter} options={[{ value: 'live', label: 'Current' }, { value: 'all', label: 'All, including ended' }]} />
      </div>
      {subs.isLoading ? <Spinner /> : subs.error ? (
        <ErrorState error={errorText(subs.error)} onRetry={() => subs.refetch()} />
      ) : shown.length === 0 ? (
        <Empty title="No subscriptions yet" message="When someone buys a plan, or you give one, it shows here." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Person or school</th>
                <th scope="col">Plan</th>
                <th scope="col">Status</th>
                <th scope="col">Renews / ends</th>
                <th scope="col">Seats</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const st = subStatus(s);
                const live = LIVE.has(s.status);
                return (
                  <tr key={s.id}>
                    <td>
                      <p className="bold">{s.audience === 'SCHOOL' ? s.salonName ?? 'School' : s.ownerName ?? 'Person'}</p>
                      <p className="tiny muted">{s.audience === 'SCHOOL' ? 'School' : 'Individual'}{s.note ? ` · ${s.note}` : ''}</p>
                    </td>
                    <td>{s.planName}</td>
                    <td>
                      <div className="row wrap" style={{ gap: 4 }}>
                        <Pill tone={st.tone}>{st.label}</Pill>
                        {s.manual && <Pill tone="neutral">Manual</Pill>}
                      </div>
                    </td>
                    <td className="small">
                      {s.status === 'TRIALING' && s.trialEnd ? `Trial ends ${day(s.trialEnd)}`
                        : s.currentPeriodEnd ? `${s.cancelAtPeriodEnd || s.manual || !live ? 'Ends' : 'Renews'} ${day(s.currentPeriodEnd)}`
                          : s.manual ? 'No end date' : '—'}
                    </td>
                    <td className="num">{s.seats ?? '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      {live && (
                        <button className="btn btn-danger-text btn-sm" onClick={() => setEnding(s)}>End plan</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Confirm
        open={!!ending}
        title="End this plan?"
        confirm="End plan"
        danger
        busy={end.isPending}
        onClose={() => setEnding(null)}
        onConfirm={() => ending && end.mutate(ending)}
        message={ending ? `${ending.audience === 'SCHOOL' ? ending.salonName : ending.ownerName} ${ending.manual ? `loses ${ending.planName} now.` : `keeps ${ending.planName} until the end of the paid period, then it stops renewing in Stripe.`}` : ''}
      />
      {giving && <GiveDialog plans={plans.filter((p) => p.active)} onClose={() => setGiving(false)} />}
    </Section>
  );
}

function GiveDialog({ plans, onClose }: { plans: Plan[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [planId, setPlanId] = useState<number>(plans[0]?.id ?? 0);
  const plan = plans.find((p) => p.id === planId) ?? null;
  const school = plan?.audience === 'SCHOOL';
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState<User | null>(null);
  const [salonId, setSalonId] = useState<number | null>(null);
  const [seats, setSeats] = useState('');
  const [until, setUntil] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(term.trim()), 300);
    return () => window.clearTimeout(t);
  }, [term]);

  const users = useQuery({
    queryKey: ['billing', 'user-search', search],
    queryFn: () => api.get<{ users: User[] }>(`/users?page=0&size=20${search ? `&search=${encodeURIComponent(search)}` : ''}`).then((r) => r.users ?? []),
    enabled: !school,
  });
  const people = useMemo(
    () => (users.data ?? []).filter((u) => u.roles?.some((r) => r === 'ROLE_STYLIST' || r === 'ROLE_MANAGER')),
    [users.data],
  );
  const salons = useQuery({ queryKey: BQK.salons, queryFn: () => api.get<SalonBrief[]>('/billing/salons'), enabled: school });
  useEffect(() => {
    if (school && salonId == null && salons.data?.length) setSalonId(salons.data[0].salonId);
  }, [school, salonId, salons.data]);

  const give = useMutation({
    mutationFn: () =>
      api.post<Sub>('/billing/subscriptions/grant', {
        planId,
        ...(school ? { salonId } : { userId: person?.userId }),
        ...(seats.trim() ? { seats: Number(seats) } : {}),
        ...(until ? { until } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: BQK.subs });
      qc.invalidateQueries({ queryKey: BQK.me });
      toast(`${s.planName} given to ${s.audience === 'SCHOOL' ? s.salonName : s.ownerName}.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });
  const ready = !!plan && (school ? salonId != null : !!person);
  const selectedSalon = salons.data?.find((s) => s.salonId === salonId);

  return (
    <Modal
      open
      onClose={onClose}
      title="Give a plan"
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!ready || give.isPending} onClick={() => { setError(null); give.mutate(); }}>
            {give.isPending ? 'Giving…' : 'Give plan'}
          </button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 14 }}>No payment is taken. Use this for staff, partners or a free period.</p>
      <div className="stack">
        <Field label="Plan" htmlFor="gv-plan">
          <select id="gv-plan" className="select" value={planId} onChange={(e) => { setPlanId(Number(e.target.value)); setError(null); }}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({AUDIENCE_LABEL[p.audience]}, {priceLabel(p)})</option>
            ))}
          </select>
        </Field>

        {school ? (
          <Field label="School" htmlFor="gv-salon">
            {salons.isLoading ? <Spinner /> : (
              <select id="gv-salon" className="select" value={salonId ?? ''} onChange={(e) => setSalonId(Number(e.target.value))}>
                {(salons.data ?? []).map((s) => (
                  <option key={s.salonId} value={s.salonId}>{s.name} ({s.seatsUsed} people)</option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <div className="field">
            <label htmlFor="gv-person">Person</label>
            {person ? (
              <div className="bl-saved">
                <Avatar name={person.fullName} url={person.avatarUrl} size={30} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="bold small" style={{ display: 'block' }}>{person.fullName}</span>
                  <span className="tiny muted">{person.email}</span>
                </span>
                <button type="button" className="btn btn-text btn-sm" onClick={() => setPerson(null)}>Change</button>
              </div>
            ) : (
              <>
                <div className="adm-search" style={{ position: 'relative' }}>
                  <input
                    id="gv-person"
                    className="input"
                    type="search"
                    placeholder="Search by name or email"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    style={{ paddingLeft: 38 }}
                  />
                  <Search size={17} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--soft)' }} />
                </div>
                {users.isLoading ? <Spinner /> : people.length === 0 ? (
                  <p className="tiny muted">No stylists or managers found.</p>
                ) : (
                  <ul className="bl-results" aria-label="People">
                    {people.map((u) => (
                      <li key={u.userId}>
                        <button type="button" onClick={() => setPerson(u)}>
                          <Avatar name={u.fullName} url={u.avatarUrl} size={28} />
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className="bold small ellipsis" style={{ display: 'block' }}>{u.fullName}</span>
                            <span className="tiny muted ellipsis" style={{ display: 'block' }}>
                              {u.roles.filter((r) => r !== 'ROLE_CLIENT').map((r) => ROLE_LABEL[r]).join(', ')}{u.salonName ? ` · ${u.salonName}` : ''}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <span className="hint">Individual plans are for stylists and managers.</span>
              </>
            )}
          </div>
        )}

        <div className="bl-two">
          {school && (
            <Field label="Seats (optional)" htmlFor="gv-seats" hint={selectedSalon ? `${selectedSalon.seatsUsed} people at this school now` : undefined}>
              <input id="gv-seats" className="input" type="number" min={1} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />
            </Field>
          )}
          <Field label="Until (optional)" htmlFor="gv-until" hint="Blank for no end date">
            <input id="gv-until" className="input" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (optional)" htmlFor="gv-note" hint="Only admins see this">
          <input id="gv-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Banner tone="danger"><span>{error}</span></Banner>}
      </div>
    </Modal>
  );
}
