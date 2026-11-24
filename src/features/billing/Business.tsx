import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { addDays, longDate, parseYmd, shortDate, today, ymd } from '@/lib/format';
import { Banner, Card, Chips, Empty, ErrorState, Field, PageHeader, Spinner } from '@/components/ui';
import { BQK, money } from './shared';
import type { SalonBrief } from './types';
import './billing.css';

// ------------------------------------------------------------------ shapes (GET /admin/business)

type Segment = 'B2B' | 'B2C' | 'STUDIO_MEMBERSHIP';
interface PlanRow {
  planId: number; name: string; audience: string; segment: Segment; studio?: string | null; currency: string;
  active: number; trialing: number; pastDue: number; manual: number; seats: number; mrrCents: number;
}
interface StudioRow {
  salonId: number; studio: string; paidCount: number; paidAmount: number; pending: number; expired: number;
  noShowDepositsKept: number; noShowAmountKept: number; memberDiscounts: number; cashAmount?: number;
}
type Roles = { clients: number; stylists: number; students: number; managers: number; admins: number };
interface Biz {
  from: string; to: string; salonId?: number | null; salonName?: string | null; currency: string;
  subscriptions: {
    kpis: { active: number; b2b: number; b2c: number; studioMemberships: number; platformMemberships: number; trialing: number; pastDue: number; manual: number; newInRange: number; cancelledInRange: number };
    mrr: { currency: string; b2bCents: number; b2cCents: number; studioMembershipCents: number; platformCents: number }[];
    byPlan: PlanRow[];
    series: { date: string; new: number; cancelled: number }[];
  };
  studioPayments: {
    kpis: { paidAmount: number; paidCount: number; pending: number; expired: number; noShowDepositsKept: number; memberDiscounts: number; cashAmount?: number };
    byStudio: StudioRow[];
    series: { date: string; paid: number }[];
  };
  growth: {
    kpis: { totalUsers: number; newUsers: number; activeUsers: number; consultations: number; signedConsultations: number; practiceConsultations: number; bookings: number; completedBookings: number; cancelledBookings: number; noShows: number };
    usersByRole: Roles;
    signupsByRole: Roles;
    signupSeries: ({ date: string } & Roles)[];
    consultationsBySource: { AI: number; MANUAL: number };
    consultationsBySalon: { studio: string; count: number }[];
    consultationSeries: { date: string; ai: number; manual: number; practice: number }[];
    bookingSeries: { date: string; booked: number; cancelled: number }[];
  };
}

const SEGMENT_LABEL: Record<Segment, string> = { B2B: 'Schools & salons', B2C: 'Stylists & client members', STUDIO_MEMBERSHIP: 'Studio membership' };
const ROLE_ROWS: { key: keyof Roles; label: string; color: string }[] = [
  { key: 'clients', label: 'Clients', color: 'var(--chart-1)' },
  { key: 'stylists', label: 'Stylists', color: 'var(--chart-2)' },
  { key: 'students', label: 'Students', color: 'var(--chart-3)' },
  { key: 'managers', label: 'Managers', color: 'var(--chart-4)' },
  { key: 'admins', label: 'Admins', color: 'var(--chart-5)' },
];

type Preset = '7' | '30' | '90' | 'year' | 'custom';

// ------------------------------------------------------------------ CSV

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function downloadCsv(name: string, head: string[], rows: unknown[][]) {
  const text = [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn btn-text btn-sm" onClick={onClick}>
      <Download size={15} /> CSV
    </button>
  );
}

// ------------------------------------------------------------------ page

/** Admin "Business": revenue and subscriptions, studio payments, and growth, for a date range and one or all studios. */
export default function Business() {
  const { user } = useAuth();
  const admin = hasRole(user, 'ROLE_ADMIN');
  const [preset, setPreset] = useState<Preset>('30');
  const [customFrom, setCustomFrom] = useState(() => ymd(addDays(today(), -29)));
  const [customTo, setCustomTo] = useState(() => ymd(today()));
  const [salonId, setSalonId] = useState<number | null>(null);

  const range = useMemo(() => {
    const t = today();
    if (preset === 'custom') return { from: customFrom, to: customTo };
    if (preset === 'year') return { from: `${t.getFullYear()}-01-01`, to: ymd(t) };
    return { from: ymd(addDays(t, -(Number(preset) - 1))), to: ymd(t) };
  }, [preset, customFrom, customTo]);
  const badRange = !range.from || !range.to || range.from > range.to;

  const salons = useQuery({ queryKey: BQK.salons, queryFn: () => api.get<SalonBrief[]>('/billing/salons'), enabled: admin });
  const q = useQuery({
    queryKey: ['admin', 'business', range.from, range.to, salonId],
    queryFn: () => {
      const p = new URLSearchParams({ from: range.from, to: range.to });
      if (salonId != null) p.set('salonId', String(salonId));
      return api.get<Biz>(`/admin/business?${p}`);
    },
    enabled: admin && !badRange,
    placeholderData: (prev) => prev,
    retry: false,
  });

  if (!admin) return <Empty title="Admins only" message="Only admins can see the business dashboard." />;
  const d = q.data;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Business"
        sub={d ? `${d.salonName ?? 'All studios'} · ${longDate(d.from)} – ${longDate(d.to)}` : 'Revenue, studio payments and growth.'}
        actions={
          <>
            <Link to="/app/plans" className="btn btn-ghost btn-sm">Plans</Link>
            <Link to="/app/payments" className="btn btn-ghost btn-sm">Payments</Link>
          </>
        }
      />
      <div className="biz-toolbar">
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <p className="label">Period</p>
          <Chips<Preset>
            label="Period"
            value={preset}
            onChange={setPreset}
            options={[
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
              { value: 'year', label: 'This year' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
        </div>
        {preset === 'custom' && (
          <div className="biz-range">
            <Field label="From" htmlFor="biz-from">
              <input id="biz-from" className="input" type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} />
            </Field>
            <Field label="To" htmlFor="biz-to">
              <input id="biz-to" className="input" type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label="Studio" htmlFor="biz-studio">
          <select
            id="biz-studio"
            className="select"
            value={salonId ?? ''}
            onChange={(e) => setSalonId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">All studios</option>
            {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
          </select>
        </Field>
      </div>

      {badRange ? (
        <Banner tone="warn"><span>Pick a start date on or before the end date.</span></Banner>
      ) : q.isLoading && !d ? <Spinner /> : q.error && !d ? (
        <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
      ) : d ? (
        <div className="stack-lg" style={{ gap: 32, opacity: q.isFetching ? 0.65 : 1, transition: 'opacity .2s' }}>
          {q.error && <Banner tone="danger"><span>{errorText(q.error)}</span></Banner>}
          <Revenue d={d} />
          <StudioPayments d={d} />
          <Growth d={d} />
        </div>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------ sections

function fileTag(d: Biz) {
  return `${d.from}_to_${d.to}${d.salonId ? `_studio-${d.salonId}` : ''}`;
}

function Revenue({ d }: { d: Biz }) {
  const k = d.subscriptions.kpis;
  const mrr = d.subscriptions.mrr.length ? d.subscriptions.mrr : [{ currency: d.currency, b2bCents: 0, b2cCents: 0, studioMembershipCents: 0, platformCents: 0 }];
  const cents = (pick: (m: (typeof mrr)[number]) => number) => mrr.map((m) => money(pick(m) / 100, m.currency)).join(' + ');
  const rows = d.subscriptions.byPlan;
  return (
    <section className="biz-section" aria-labelledby="biz-rev">
      <header>
        <h2 id="biz-rev">Revenue &amp; subscriptions</h2>
        <p className="small muted">
          Monthly revenue (est.) is what today's subscriptions bring Vela Muse each month. Schools &amp; salons (B2B) pay for their people;
          stylists &amp; client members (B2C) pay for themselves. Studio memberships are paid into each studio's own Stripe, so they're shown
          separately and aren't Vela Muse revenue.
        </p>
      </header>
      <div className="biz-kpis">
        <Kpi label="Monthly revenue (est.)" value={cents((m) => m.platformCents)} hint="Paid to Vela Muse" />
        <Kpi label="From schools & salons (B2B)" value={cents((m) => m.b2bCents)} hint={`${k.b2b} subscription${k.b2b === 1 ? '' : 's'}`} />
        <Kpi label="From stylists & client members (B2C)" value={cents((m) => m.b2cCents)} hint={`${k.b2c} subscription${k.b2c === 1 ? '' : 's'}`} />
        <Kpi label="Studio memberships (est. / month)" value={cents((m) => m.studioMembershipCents)} hint={`${k.studioMemberships} member${k.studioMemberships === 1 ? '' : 's'} · paid to studios`} />
        <Kpi label="Active subscriptions" value={String(k.active)} hint={`${k.platformMemberships} Vela Muse client member${k.platformMemberships === 1 ? '' : 's'}`} />
        <Kpi label="On a free trial" value={String(k.trialing)} hint="Right now" />
        <Kpi label="Payment problems" value={String(k.pastDue)} hint="Last payment failed" />
        <Kpi label="Given free" value={String(k.manual)} hint="No payment taken" />
        <Kpi label="New in this period" value={String(k.newInRange)} />
        <Kpi label="Cancelled in this period" value={String(k.cancelledInRange)} />
      </div>

      <SeriesCard
        title="New and cancelled subscriptions"
        data={d.subscriptions.series}
        series={[
          { key: 'new', label: 'New', color: 'var(--chart-1)' },
          { key: 'cancelled', label: 'Cancelled', color: 'var(--chart-2)' },
        ]}
        empty="No subscriptions started or ended in this period."
      />

      <TableCard
        title="By plan"
        subtitle="Current subscribers of each plan"
        onCsv={() => downloadCsv(`plans_${fileTag(d)}.csv`,
          ['Plan', 'Type', 'Studio', 'Active', 'Free trial', 'Payment problem', 'Given free', 'Seats', 'Currency', 'Monthly revenue (est.)'],
          rows.map((r) => [r.name, SEGMENT_LABEL[r.segment] ?? r.segment, r.studio ?? '', r.active, r.trialing, r.pastDue, r.manual, r.seats, r.currency.toUpperCase(), (r.mrrCents / 100).toFixed(2)]))}
        empty={rows.length === 0 ? 'No one has a plan yet.' : null}
      >
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Plan</th><th scope="col">Type</th><th scope="col">Studio</th>
              <th scope="col" className="r">Active</th><th scope="col" className="r">Trial</th><th scope="col" className="r">Payment problem</th>
              <th scope="col" className="r">Given free</th><th scope="col" className="r">Seats</th><th scope="col" className="r">Monthly (est.)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.planId}>
                <td className="bold">{r.name}</td>
                <td className="small">{SEGMENT_LABEL[r.segment] ?? r.segment}</td>
                <td className="small">{r.studio ?? (r.segment === 'STUDIO_MEMBERSHIP' ? '' : 'Vela Muse')}</td>
                <td className="num r">{r.active}</td>
                <td className="num r">{r.trialing}</td>
                <td className="num r">{r.pastDue}</td>
                <td className="num r">{r.manual}</td>
                <td className="num r">{r.seats}</td>
                <td className="num r">{money(r.mrrCents / 100, r.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>
    </section>
  );
}

function StudioPayments({ d }: { d: Biz }) {
  const k = d.studioPayments.kpis;
  const rows = d.studioPayments.byStudio;
  const usd = (v: number) => money(v, d.currency);
  return (
    <section className="biz-section" aria-labelledby="biz-pay">
      <header>
        <h2 id="biz-pay">Studio payments</h2>
        <p className="small muted">Deposits and full payments clients made when booking. This money goes to each studio's own Stripe.</p>
      </header>
      <div className="biz-kpis">
        <Kpi label="Paid (card and cash)" value={usd(k.paidAmount)} hint={`${k.paidCount} payment${k.paidCount === 1 ? '' : 's'}`} />
        <Kpi label="Paid in cash" value={usd(k.cashAmount ?? 0)} hint={`Card online ${usd(Math.max(0, k.paidAmount - (k.cashAmount ?? 0)))}`} />
        <Kpi label="Waiting for payment" value={String(k.pending)} hint="Times held right now" />
        <Kpi label="Not paid in time" value={String(k.expired)} hint="Booking released" />
        <Kpi label="No-show deposits kept" value={String(k.noShowDepositsKept)} />
        <Kpi label="Member discounts given" value={usd(k.memberDiscounts)} hint="Money off for members" />
      </div>
      <SeriesCard
        title="Paid per day"
        data={d.studioPayments.series}
        series={[{ key: 'paid', label: 'Paid', color: 'var(--chart)' }]}
        format={(v) => usd(v)}
        empty="No payments in this period."
      />
      <TableCard
        title="By studio"
        onCsv={() => downloadCsv(`studio-payments_${fileTag(d)}.csv`,
          ['Studio', 'Payments', 'Paid', 'Waiting', 'Not paid in time', 'No-show deposits kept', 'No-show amount kept', 'Member discounts given'],
          rows.map((r) => [r.studio, r.paidCount, r.paidAmount.toFixed(2), r.pending, r.expired, r.noShowDepositsKept, r.noShowAmountKept.toFixed(2), r.memberDiscounts.toFixed(2)]))}
        empty={rows.length === 0 ? 'No studio payments in this period.' : null}
      >
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Studio</th><th scope="col" className="r">Payments</th><th scope="col" className="r">Paid</th>
              <th scope="col" className="r">Waiting</th><th scope="col" className="r">Not paid in time</th>
              <th scope="col" className="r">No-show deposits kept</th><th scope="col" className="r">Member discounts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.salonId}>
                <td className="bold">{r.studio}</td>
                <td className="num r">{r.paidCount}</td>
                <td className="num r">{usd(r.paidAmount)}</td>
                <td className="num r">{r.pending}</td>
                <td className="num r">{r.expired}</td>
                <td className="num r">{r.noShowDepositsKept}{r.noShowAmountKept ? ` · ${usd(r.noShowAmountKept)}` : ''}</td>
                <td className="num r">{usd(r.memberDiscounts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>
    </section>
  );
}

function Growth({ d }: { d: Biz }) {
  const g = d.growth;
  const k = g.kpis;
  const totalRoles = ROLE_ROWS.reduce((s, r) => s + (g.usersByRole[r.key] ?? 0), 0);
  const maxRole = Math.max(1, ...ROLE_ROWS.map((r) => g.usersByRole[r.key] ?? 0));
  const bySalon = g.consultationsBySalon;
  const maxSalon = Math.max(1, ...bySalon.map((s) => s.count));
  const src = g.consultationsBySource ?? { AI: 0, MANUAL: 0 };
  return (
    <section className="biz-section" aria-labelledby="biz-grow">
      <header>
        <h2 id="biz-grow">Growth &amp; usage</h2>
        <p className="small muted">Who joined, who used the app, and how much consulting and booking happened.</p>
      </header>
      <div className="biz-kpis">
        <Kpi label="People on Vela Muse" value={String(k.totalUsers)} />
        <Kpi label="New sign-ups" value={String(k.newUsers)} hint="In this period" />
        <Kpi label="Active people" value={String(k.activeUsers)} hint="Used the app in this period" />
        <Kpi label="Consultations" value={String(k.consultations)} hint={`${k.signedConsultations} signed by the client`} />
        <Kpi label="Student practice" value={String(k.practiceConsultations)} hint="Practice consultations" />
        <Kpi label="Bookings" value={String(k.bookings)} hint={`${k.completedBookings} completed`} />
        <Kpi label="Cancelled bookings" value={String(k.cancelledBookings)} />
        <Kpi label="No-shows" value={String(k.noShows)} />
      </div>

      <div className="biz-split">
        <ChartFrame title="People by role" subtitle={`${totalRoles} in total`}>
          <div className="biz-bars">
            {ROLE_ROWS.map((r) => {
              const v = g.usersByRole[r.key] ?? 0;
              return (
                <div key={r.key} className="biz-bar">
                  <span className="name">{r.label}</span>
                  <span className="track" aria-hidden="true"><span className="fill" style={{ display: 'block', width: `${(v / maxRole) * 100}%` }} /></span>
                  <span className="num bold">{v}</span>
                </div>
              );
            })}
          </div>
        </ChartFrame>
        <ChartFrame
          title="Consultations by studio"
          action={bySalon.length ? <CsvButton onClick={() => downloadCsv(`consultations-by-studio_${fileTag(d)}.csv`, ['Studio', 'Consultations'], bySalon.map((s) => [s.studio, s.count]))} /> : undefined}
        >
          {bySalon.length === 0 ? <ChartEmpty text="No consultations in this period." /> : (
            <div className="biz-bars">
              {bySalon.map((s) => (
                <div key={s.studio} className="biz-bar">
                  <span className="name" title={s.studio}>{s.studio}</span>
                  <span className="track" aria-hidden="true"><span className="fill" style={{ display: 'block', width: `${(s.count / maxSalon) * 100}%` }} /></span>
                  <span className="num bold">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </ChartFrame>
      </div>

      <SeriesCard
        title="Sign-ups per day"
        subtitle="By role"
        data={g.signupSeries}
        stacked
        series={ROLE_ROWS.map((r) => ({ key: r.key, label: r.label, color: r.color }))}
        empty="No one signed up in this period."
      />
      <SeriesCard
        title="Consultations: AI or written by staff"
        subtitle={`${src.AI} with AI analysis · ${src.MANUAL} written by staff · ${k.practiceConsultations} student practice`}
        data={g.consultationSeries}
        stacked
        series={[
          { key: 'ai', label: 'AI analysis', color: 'var(--chart-1)' },
          { key: 'manual', label: 'Written by staff', color: 'var(--chart-2)' },
        ]}
        empty="No consultations in this period."
      />
      <SeriesCard
        title="Bookings made and cancelled"
        data={g.bookingSeries}
        series={[
          { key: 'booked', label: 'Booked', color: 'var(--chart-1)' },
          { key: 'cancelled', label: 'Cancelled', color: 'var(--chart-2)' },
        ]}
        empty="No bookings in this period."
      />
    </section>
  );
}

// ------------------------------------------------------------------ pieces

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <div className="biz-kpi">
        <span className="label">{label}</span>
        <span className="value num">{value}</span>
        {hint && <span className="hint">{hint}</span>}
      </div>
    </Card>
  );
}

function ChartFrame({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <div className="row between wrap" style={{ alignItems: 'flex-start', gap: 8 }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 17, margin: 0 }}>{title}</h3>
          {subtitle && <p className="small muted" style={{ marginTop: 2 }}>{subtitle}</p>}
        </div>
        {action}
      </div>
      <div style={{ marginTop: 14 }}>{children}</div>
    </Card>
  );
}

function TableCard({ title, subtitle, onCsv, empty, children }: { title: string; subtitle?: string; onCsv: () => void; empty: string | null; children: React.ReactNode }) {
  return (
    <ChartFrame title={title} subtitle={subtitle} action={empty ? undefined : <CsvButton onClick={onCsv} />}>
      {empty ? <ChartEmpty text={empty} /> : <div className="table-wrap">{children}</div>}
    </ChartFrame>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="muted center" style={{ padding: '18px 0' }}>{text}</p>;
}

interface SeriesDef { key: string; label: string; color: string }
type Point = { date: string; label: string } & Record<string, number | string>;

/** Daily points, or weekly ones when the period is long (so bars stay readable). */
function bucket(rows: { date: string }[], keys: string[]): { points: Point[]; weekly: boolean } {
  const weekly = rows.length > 92;
  if (!weekly) {
    return {
      points: rows.map((r) => {
        const x = r as unknown as Record<string, number>;
        const p: Point = { date: r.date, label: shortDate(parseYmd(r.date)) };
        keys.forEach((k) => (p[k] = Number(x[k] ?? 0)));
        return p;
      }),
      weekly,
    };
  }
  const out: Point[] = [];
  rows.forEach((r, i) => {
    const x = r as unknown as Record<string, number>;
    if (i % 7 === 0) out.push({ date: r.date, label: `Week of ${shortDate(parseYmd(r.date))}` });
    const p = out[out.length - 1];
    keys.forEach((k) => (p[k] = Number(p[k] ?? 0) + Number(x[k] ?? 0)));
  });
  return { points: out, weekly };
}

const axisTick = { fill: 'var(--muted)', fontSize: 11 };
const md = (ymdStr: string) => {
  const d = parseYmd(ymdStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const compact = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v * 100) / 100));

function SeriesCard({ title, subtitle, data, series, stacked, format, empty }: {
  title: string; subtitle?: string; data: { date: string }[]; series: SeriesDef[]; stacked?: boolean; format?: (v: number) => string; empty: string;
}) {
  const [asTable, setAsTable] = useState(false);
  const keys = series.map((s) => s.key);
  const { points, weekly } = useMemo(() => bucket(data ?? [], keys), [data, keys.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const totals = series.map((s) => points.reduce((sum, p) => sum + Number(p[s.key] ?? 0), 0));
  const fmt = format ?? ((v: number) => String(v));
  const none = totals.every((t) => t === 0);
  const sub = [subtitle, weekly ? 'Weekly totals' : null].filter(Boolean).join(' · ');
  return (
    <ChartFrame
      title={title}
      subtitle={sub || undefined}
      action={none ? undefined : <button className="btn btn-text btn-sm" onClick={() => setAsTable((v) => !v)}>{asTable ? 'Show chart' : 'Show table'}</button>}
    >
      {none ? <ChartEmpty text={empty} /> : asTable ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th scope="col">{weekly ? 'Week' : 'Date'}</th>{series.map((s) => <th key={s.key} scope="col" className="r">{s.label}</th>)}</tr>
            </thead>
            <tbody>
              {points.filter((p) => keys.some((k) => Number(p[k]) !== 0)).reverse().map((p) => (
                <tr key={p.date}>
                  <td>{p.label}</td>
                  {series.map((s) => <td key={s.key} className="num r">{fmt(Number(p[s.key] ?? 0))}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <figure style={{ margin: 0 }} aria-label={`${title}: ${series.map((s, i) => `${s.label} ${fmt(totals[i])}`).join(', ')}. Use Show table for each day.`}>
          {series.length > 1 && (
            <ul className="biz-legend">
              {series.map((s, i) => (
                <li key={s.key}><i style={{ background: s.color }} aria-hidden="true" />{s.label} <span className="num bold" style={{ color: 'var(--ink)' }}>{fmt(totals[i])}</span></li>
              ))}
            </ul>
          )}
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="18%" barGap={2}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="date" tickFormatter={md} tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={24} />
                <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={format ? compact : undefined} />
                <Tooltip
                  cursor={{ fill: 'var(--warm)' }}
                  content={({ active, payload }) => {
                    const p = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
                    if (!p) return null;
                    return (
                      <div className="biz-tooltip">
                        <div className="tiny muted" style={{ marginBottom: 4 }}>{p.label}</div>
                        {series.map((s) => (
                          <div key={s.key} className="row" style={{ gap: 6 }}>
                            <i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block' }} />
                            <span>{s.label}</span>
                            <span className="bold num" style={{ marginLeft: 'auto' }}>{fmt(Number(p[s.key] ?? 0))}</span>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
                {series.map((s, i) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    fill={s.color}
                    stackId={stacked ? 'a' : undefined}
                    stroke={stacked ? 'var(--card)' : undefined}
                    strokeWidth={stacked ? 1 : 0}
                    radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </ChartFrame>
  );
}
