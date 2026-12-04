import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { longDate, parseYmd, shortDate, usd } from '@/lib/format';
import { Card, ErrorState, PageHeader, Segmented, Spinner } from '@/components/ui';
import { useSalonChoice } from './shared';

interface AnalyticsData {
  salonName?: string;
  timeZone?: string;
  from?: string;
  to?: string;
  totals?: {
    consultations?: number;
    signed?: number;
    signRate?: number | null;
    avgClarity?: number | null;
    avgClientConfidence?: number | null;
    signedServiceValue?: number | null;
    withCriticalConflict?: number;
  };
  daily?: { date: string; consultations: number; avgClarity: number | null }[];
  topConflicts?: { title: string; count: number; critical?: number }[];
  stylists?: { name: string; consultations: number; avgClarity: number | null; avgClientConfidence: number | null; signRate: number | null }[];
  supervision?: { studentConsultations?: number; approved?: number; waiting?: number; sentBack?: number };
}

const pct = (v?: number | null) => (v == null ? '—' : `${Math.round(v)}%`);
const one = (v?: number | null) => (v == null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(1));
const md = (ymd: string) => {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

function useNarrow(px = 560) {
  const get = () => typeof window !== 'undefined' && window.matchMedia?.(`(max-width: ${px}px)`).matches;
  const [narrow, setNarrow] = useState<boolean>(!!get());
  useEffect(() => {
    const m = window.matchMedia?.(`(max-width: ${px}px)`);
    if (!m) return;
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [px]);
  return narrow;
}

/** Salon analytics from real consultations: managers see their salon, admins all salons or one. */
export default function Analytics() {
  const { user } = useAuth();
  const { salonId, picker, admin } = useSalonChoice(user, true);
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const q = useQuery({
    queryKey: ['manager', 'analytics', admin ? salonId : 'own', days],
    queryFn: () => api.get<AnalyticsData>(`/analytics/salon?days=${days}${admin && salonId ? `&salonId=${salonId}` : ''}`),
    placeholderData: (prev) => prev,
  });
  const d = q.data;
  const range = d?.from && d?.to ? `${longDate(d.from)} – ${longDate(d.to)}` : '';

  return (
    <>
      <PageHeader title="Salon analytics" sub={d ? [d.salonName, range].filter(Boolean).join(' · ') : ' '} />
      <div className="mgr-toolbar">
        <Segmented label="Period" value={days} onChange={setDays}
          options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
        {picker}
      </div>
      {q.isLoading && !d ? <Spinner /> : q.error && !d ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : d ? <Content d={d} /> : null}
    </>
  );
}

function Content({ d }: { d: AnalyticsData }) {
  const t = d.totals ?? {};
  const total = t.consultations ?? 0;
  const daily = d.daily ?? [];
  const conflicts = d.topConflicts ?? [];
  const stylists = d.stylists ?? [];
  const sup = d.supervision ?? {};
  const [asTable, setAsTable] = useState(false);

  return (
    <div className="stack-lg">
      <div className="grid-4">
        <Kpi label="Consultations" value={String(total)} />
        <Kpi label="Signed" value={pct(t.signRate)} note={`${t.signed ?? 0} of ${total}`} />
        <Kpi label="Avg clarity score" value={one(t.avgClarity)} note="out of 100" />
        <Kpi label="Signed service value" value={usd(t.signedServiceValue ?? 0)} />
      </div>

      <ChartCard title="Consultations per day"
        subtitle={`Average client confidence ${one(t.avgClientConfidence)} / 5 · ${t.withCriticalConflict ?? 0} with a critical risk`}
        action={<button className="btn btn-text btn-sm" onClick={() => setAsTable((v) => !v)}>{asTable ? 'Show chart' : 'Show table'}</button>}>
        {total === 0 ? <ChartEmpty text="No consultations in this period." /> : asTable ? <DailyTable daily={daily} /> : <TrendChart daily={daily} />}
      </ChartCard>

      <ChartCard title="Most common risks flagged" subtitle="Times each conflict came up in a consultation">
        {conflicts.length === 0 ? <ChartEmpty text="No risks flagged in this period." /> : <RiskBars items={conflicts} />}
      </ChartCard>

      <ChartCard title="By stylist" subtitle="Professional who signed (or ran) the consultation">
        {stylists.length === 0 ? (
          <ChartEmpty text="No consultations in this period." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Stylist</th><th style={{ textAlign: 'right' }}>Consults</th><th style={{ textAlign: 'right' }}>Avg clarity</th><th style={{ textAlign: 'right' }}>Client conf.</th><th style={{ textAlign: 'right' }}>Signed</th></tr>
              </thead>
              <tbody>
                {stylists.map((r) => (
                  <tr key={r.name}>
                    <td className="bold">{r.name}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{r.consultations}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{one(r.avgClarity)}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{one(r.avgClientConfidence)}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{Math.round(r.signRate ?? 0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Student supervision">
        <div className="mgr-mini">
          {[
            ['Student consultations', sup.studentConsultations],
            ['Approved', sup.approved],
            ['Waiting', sup.waiting],
            ['Sent back', sup.sentBack],
          ].map(([label, v]) => (
            <div key={label as string}>
              <p className="v num">{(v as number | undefined) ?? 0}</p>
              <p className="tiny muted">{label}</p>
            </div>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card>
      <div className="stat">
        <span className="label">{label}</span>
        <span className="value num">{value}</span>
        {note && <span className="hint">{note}</span>}
      </div>
    </Card>
  );
}

function ChartCard({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <h2 style={{ fontSize: 19 }}>{title}</h2>
          {subtitle && <p className="small muted" style={{ marginTop: 2 }}>{subtitle}</p>}
        </div>
        {action}
      </div>
      <div style={{ marginTop: 14 }}>{children}</div>
    </Card>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="muted center" style={{ padding: '18px 0' }}>{text}</p>;
}

const axisTick = { fill: 'var(--muted)', fontSize: 11 };

function TrendChart({ daily }: { daily: NonNullable<AnalyticsData['daily']> }) {
  const total = daily.reduce((s, x) => s + (x.consultations ?? 0), 0);
  const last = daily.length - 1;
  return (
    <figure style={{ margin: 0 }} aria-label={`Consultations per day, ${daily.length} days, ${total} in total. Use Show table for the values.`}>
      <div style={{ width: '100%', height: 220 }}>
        <ResponsiveContainer>
          <AreaChart data={daily} margin={{ top: 10, right: 28, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={md} tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={44} />
            <Tooltip cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as { date: string; consultations: number } | undefined;
                if (!p) return null;
                return (
                  <div className="mgr-tooltip">
                    <div className="row" style={{ gap: 6 }}>
                      <span aria-hidden="true" style={{ width: 12, height: 2, background: 'var(--chart)', display: 'inline-block' }} />
                      <span className="bold num">{p.consultations}</span>
                    </div>
                    <div className="tiny muted">{shortDate(parseYmd(p.date))}</div>
                  </div>
                );
              }} />
            <Area type="linear" dataKey="consultations" name="Consultations" stroke="var(--chart)" strokeWidth={2} fill="var(--chart)" fillOpacity={0.1}
              isAnimationActive={false}
              activeDot={{ r: 4, fill: 'var(--chart)', stroke: 'var(--card)', strokeWidth: 2 }}
              dot={(props: { cx?: number; cy?: number; index?: number }) =>
                props.index === last && props.cx != null && props.cy != null ? (
                  <g key="end">
                    <circle cx={props.cx} cy={props.cy} r={4} fill="var(--chart)" stroke="var(--card)" strokeWidth={2} />
                    <text x={props.cx + 8} y={props.cy + 4} fontSize={11} fontWeight={600} fill="var(--ink)">{daily[last].consultations}</text>
                  </g>
                ) : <g key={`d${props.index}`} />
              } />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

function DailyTable({ daily }: { daily: NonNullable<AnalyticsData['daily']> }) {
  const rows = daily.filter((e) => e.consultations > 0).reverse();
  if (!rows.length) return <ChartEmpty text="No consultations in this period." />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Date</th><th style={{ textAlign: 'right' }}>Consultations</th><th style={{ textAlign: 'right' }}>Avg clarity</th></tr></thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.date}>
              <td>{longDate(e.date)}</td>
              <td className="num" style={{ textAlign: 'right' }}>{e.consultations}</td>
              <td className="num" style={{ textAlign: 'right' }}>{e.avgClarity == null ? '—' : Math.round(e.avgClarity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RiskBars({ items }: { items: NonNullable<AnalyticsData['topConflicts']> }) {
  const narrow = useNarrow();
  const yWidth = narrow ? 120 : 220;
  const maxChars = narrow ? 16 : 30;
  const data = items.map((i) => ({ ...i, label: i.title.length > maxChars ? `${i.title.slice(0, maxChars - 1)}…` : i.title }));
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <>
      {narrow ? (
        // Phones: the full name above each bar instead of a squeezed, cut-off axis label.
        <ul className="mgr-hbars" aria-hidden="true">
          {items.map((i) => (
            <li key={i.title}>
              <span className="mgr-hbar-head"><span>{i.title}</span><span className="bold">{i.count}</span></span>
              <span className="mgr-hbar-track"><span className="mgr-hbar-fill" style={{ width: `${(i.count / max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      ) : (
      <div style={{ width: '100%', height: Math.max(120, data.length * 38 + 10) }} aria-hidden="true">
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }} barCategoryGap={10}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={yWidth} tick={{ fill: 'var(--ink)', fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: 'var(--warm)' }}
              content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as { title: string; count: number; critical?: number } | undefined;
                if (!p) return null;
                return (
                  <div className="mgr-tooltip">
                    <div className="bold">{p.title}</div>
                    <div className="tiny muted">{p.count} times{p.critical ? ` · ${p.critical} critical` : ''}</div>
                  </div>
                );
              }} />
            <Bar dataKey="count" fill="var(--chart)" radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}>
              <LabelList dataKey="count" position="right" fill="var(--ink)" fontSize={12} fontWeight={600} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      )}
      {/* Readable list for screen readers and the critical counts (never color alone). */}
      <ul className="mgr-bars-list sr-only">
        {items.map((i) => <li key={i.title}>{i.title}: {i.count} times{i.critical ? `, ${i.critical} critical` : ''}</li>)}
      </ul>
      {items.some((i) => i.critical) && (
        <p className="tiny muted row" style={{ gap: 6, marginTop: 6 }}>
          <AlertTriangle size={13} aria-hidden="true" />
          {items.filter((i) => i.critical).map((i) => `${i.title}: ${i.critical} critical`).join(' · ')}
        </p>
      )}
    </>
  );
}
