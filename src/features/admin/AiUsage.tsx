// AI usage: how much the AI key is used, by whom and in which studio (admins: every studio or one).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, ChevronRight, RefreshCw, Save } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Card, Empty, Field, Load, PageHeader, Pill, Section, Segmented, Stat, useToast } from '@/components/ui';
import { useSalons } from './shared';
import './admin.css';

export interface UsageTotals {
  calls: number;
  failed: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgSeconds: number | null;
  estimatedCost: number | null;
  /** Successful consultation analyses (key tests are free). */
  analyses: number;
  /** analyses x the price per analysis; null when no price is set. */
  charged: number | null;
}
interface UsageRow extends UsageTotals { userId?: number | null; name?: string | null; email?: string | null; role?: string | null; salonName?: string | null; lastUsed?: string | null }
interface SalonUsage extends UsageTotals { salonId: number | null; name: string }
interface Recent { at: string; name?: string | null; role?: string | null; salonName?: string | null; purpose: string; model?: string | null; totalTokens?: number | null; durationMs?: number | null; success: boolean; error?: string | null }
export interface UsageReport {
  days: number;
  from: string;
  to: string;
  totals: UsageTotals;
  prices: Prices;
  byDay: { date: string; calls: number; tokens: number }[];
  byUser: UsageRow[];
  bySalon: SalonUsage[];
  recent: Recent[];
}

export interface Prices { inputPerMillion: number; outputPerMillion: number; perAnalysis: number; set: boolean; charging: boolean }

export const useAiUsage = (days: number, salonId?: number | null) =>
  useQuery({
    queryKey: ['admin', 'ai-usage', days, salonId ?? 'all'],
    queryFn: () => api.get<UsageReport>(`/ai/usage?days=${days}${salonId ? `&salonId=${salonId}` : ''}`),
  });

const nf = new Intl.NumberFormat('en-US');
export const tokens = (n: number | null | undefined) =>
  n == null ? '—' : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${Math.round(n / 1000)}k` : nf.format(n);
export const money = (n: number | null | undefined) => (n == null ? '—' : n > 0 && n < 0.01 ? '< $0.01' : `$${n.toFixed(2)}`);
const rate = (n: number) => `$${n < 0.01 ? n : n.toFixed(2)}`;
const ROLE: Record<string, string> = {
  ROLE_ADMIN: 'Admin', ROLE_MANAGER: 'Manager', ROLE_STYLIST: 'Stylist', ROLE_STUDENT: 'Student', ROLE_CLIENT: 'Client',
};
const md = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const axisTick = { fill: 'var(--muted)', fontSize: 12 };
const priceText = (n: number) => (n > 0 ? rate(n) : 'Not set');

/** Admin-set prices: what the AI key costs per million tokens, and what a studio pays per analysis. */
function PricesCard({ prices }: { prices: Prices }) {
  const { user } = useAuth();
  const admin = user?.activeRole === 'ROLE_ADMIN';
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const str = (n: number) => (n > 0 ? String(n) : '');
  const [form, setForm] = useState({ input: str(prices.inputPerMillion), output: str(prices.outputPerMillion), analysis: str(prices.perAnalysis) });
  useEffect(() => {
    if (!editing) setForm({ input: str(prices.inputPerMillion), output: str(prices.outputPerMillion), analysis: str(prices.perAnalysis) });
  }, [editing, prices.inputPerMillion, prices.outputPerMillion, prices.perAnalysis]);

  const bad = (v: string) => v.trim() !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100000);
  const problem = bad(form.input) || bad(form.output) || bad(form.analysis) ? 'Enter a price from 0 to 100,000, or leave it empty.' : null;
  const num = (v: string) => (v.trim() === '' ? 0 : Number(v));

  const save = useMutation({
    mutationFn: () => api.put<Prices>('/ai/usage/prices', { inputPerMillion: num(form.input), outputPerMillion: num(form.output), perAnalysis: num(form.analysis) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'ai-usage'] });
      setEditing(false);
      toast('AI prices saved.');
    },
    onError: (e) => toast(errorText(e), true),
  });

  return (
    <Card>
      <div className="row between wrap" style={{ gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 18 }}>Prices</h2>
          <p className="small muted" style={{ marginTop: 4 }}>
            {admin ? 'Set what the AI key costs and what a studio pays for each analysis. US dollars.' : 'Set by the admin. US dollars.'}
          </p>
        </div>
        {admin && !editing && <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)} id="ai-prices-edit">Edit prices</button>}
      </div>
      {editing ? (
        <form
          id="ai-prices-form"
          onSubmit={(e) => { e.preventDefault(); if (!problem) save.mutate(); }}
          style={{ marginTop: 14 }}
        >
          <div className="grid-3">
            <Field label="Input tokens, per 1 million" hint="Text and photos sent to the AI" htmlFor="price-in">
              <input id="price-in" className="input" inputMode="decimal" placeholder="e.g. 0.30" value={form.input} onChange={(e) => setForm({ ...form, input: e.target.value })} />
            </Field>
            <Field label="Output tokens, per 1 million" hint="Includes thinking tokens" htmlFor="price-out">
              <input id="price-out" className="input" inputMode="decimal" placeholder="e.g. 2.50" value={form.output} onChange={(e) => setForm({ ...form, output: e.target.value })} />
            </Field>
            <Field label="Price per analysis" hint="Charged per successful analysis" htmlFor="price-analysis">
              <input id="price-analysis" className="input" inputMode="decimal" placeholder="e.g. 0.50" value={form.analysis} onChange={(e) => setForm({ ...form, analysis: e.target.value })} />
            </Field>
          </div>
          {problem && <p className="small" style={{ color: 'var(--danger)', marginTop: 8 }}>{problem}</p>}
          <div className="row" style={{ gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!!problem || save.isPending}><Save size={16} /> {save.isPending ? 'Saving…' : 'Save prices'}</button>
          </div>
        </form>
      ) : (
        <div className="grid-3" style={{ marginTop: 14 }} id="ai-prices">
          <div><span className="small muted">Input tokens / 1M</span><div className="bold">{priceText(prices.inputPerMillion)}</div></div>
          <div><span className="small muted">Output tokens / 1M</span><div className="bold">{priceText(prices.outputPerMillion)}</div></div>
          <div><span className="small muted">Per analysis</span><div className="bold">{priceText(prices.perAnalysis)}</div></div>
        </div>
      )}
    </Card>
  );
}

export default function AiUsagePage() {
  const [days, setDays] = useState('30');
  const [salonId, setSalonId] = useState<number | null>(null);
  const salons = useSalons();
  const q = useAiUsage(Number(days), salonId);

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="AI usage"
        sub="How much the AI key is used, by whom and in which studio."
        actions={<button className="btn btn-ghost btn-sm" onClick={() => q.refetch()}><RefreshCw size={16} /> Refresh</button>}
      />
      <div className="row wrap" style={{ gap: 12, marginBottom: 16 }}>
        <Segmented label="Period" value={days} onChange={setDays}
          options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
        <select className="select" style={{ maxWidth: 280 }} aria-label="Studio" value={salonId ?? ''}
          onChange={(e) => setSalonId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">All studios</option>
          {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
        </select>
      </div>

      <Load q={q}>
        {(r) => (
          <div className="stack" style={{ gap: 20 }}>
            <div className="grid-4">
              <Stat label="AI requests" value={nf.format(r.totals.calls)}
                hint={`${r.totals.failed ? `${r.totals.failed} failed` : 'None failed'}${r.totals.avgSeconds == null ? '' : ` · ${r.totals.avgSeconds}s average`}`} />
              <Stat label="Tokens used" value={tokens(r.totals.totalTokens)}
                hint={`${tokens(r.totals.promptTokens)} in · ${tokens(r.totals.outputTokens)} out${
                  r.totals.totalTokens - r.totals.promptTokens - r.totals.outputTokens > 0
                    ? ` · ${tokens(r.totals.totalTokens - r.totals.promptTokens - r.totals.outputTokens)} thinking` : ''}`} />
              <Stat label="Estimated cost" value={r.prices.set ? money(r.totals.estimatedCost) : '—'}
                hint={r.prices.set ? 'What the AI key cost' : 'Set token prices below'} />
              <Stat label="Charged to studios" value={r.prices.charging ? money(r.totals.charged) : '—'}
                hint={r.prices.charging ? `${nf.format(r.totals.analyses)} ${r.totals.analyses === 1 ? 'analysis' : 'analyses'} × ${rate(r.prices.perAnalysis)}` : 'Set a price per analysis below'} />
            </div>

            <PricesCard prices={r.prices} />

            <Card>
              <div className="row between wrap">
                <h2 style={{ fontSize: 18 }}>Requests per day</h2>
                <span className="small muted">{md(r.from)} – {md(r.to)}</span>
              </div>
              {r.totals.calls === 0 ? (
                <Empty icon={<Bot size={36} />} title="No AI requests in this period" />
              ) : (
                <div style={{ height: 240, marginTop: 8 }} id="ai-usage-chart">
                  <ResponsiveContainer>
                    <BarChart data={r.byDay} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="18%">
                      <CartesianGrid vertical={false} stroke="var(--line)" />
                      <XAxis dataKey="date" tickFormatter={md} tick={axisTick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={24} />
                      <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={40} />
                      <Tooltip
                        cursor={{ fill: 'var(--subtle)' }}
                        labelFormatter={(d) => md(String(d))}
                        formatter={(v: number, k: string) => (k === 'calls' ? [nf.format(v), 'Requests'] : [tokens(v), 'Tokens'])}
                        contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--ink)' }}
                      />
                      <Bar dataKey="calls" fill="var(--champagne)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Section title="Who used it" count={r.byUser.length}>
              {r.byUser.length === 0 ? <Card><Empty title="Nobody used the AI in this period" /></Card> : (
                <div className="table-wrap" id="ai-usage-people">
                  <table className="table">
                    <thead>
                      <tr><th>Person</th><th>Role</th><th>Studio</th><th className="num">Analyses</th><th className="num">Tokens</th>
                        {r.prices.set && <th className="num">Cost</th>}{r.prices.charging && <th className="num">Charged</th>}<th>Last used</th></tr>
                    </thead>
                    <tbody>
                      {r.byUser.map((u) => (
                        <tr key={u.userId ?? u.email ?? 'unknown'}>
                          <td><span className="bold">{u.name || 'Unknown'}</span>{u.email && <span className="small muted" style={{ display: 'block' }}>{u.email}</span>}</td>
                          <td>{u.role ? ROLE[u.role] ?? u.role : '—'}</td>
                          <td>{u.salonName || '—'}</td>
                          <td className="num">{nf.format(u.calls)}{u.failed > 0 && <span className="small muted"> ({u.failed} failed)</span>}</td>
                          <td className="num">{tokens(u.totalTokens)}</td>
                          {r.prices.set && <td className="num">{money(u.estimatedCost)}</td>}
                          {r.prices.charging && <td className="num">{money(u.charged)}</td>}
                          <td className="small">{when(u.lastUsed)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            {r.bySalon.length > 0 && (
              <Section title="By studio" count={r.bySalon.length}>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Studio</th><th className="num">Analyses</th><th className="num">Tokens</th>{r.prices.set && <th className="num">Cost</th>}{r.prices.charging && <th className="num">Charged</th>}<th className="num">Failed</th></tr></thead>
                    <tbody>
                      {r.bySalon.map((s) => (
                        <tr key={s.salonId ?? 'none'}>
                          <td className="bold">{s.name}</td>
                          <td className="num">{nf.format(s.calls)}</td>
                          <td className="num">{tokens(s.totalTokens)}</td>
                          {r.prices.set && <td className="num">{money(s.estimatedCost)}</td>}
                          {r.prices.charging && <td className="num">{money(s.charged)}</td>}
                          <td className="num">{s.failed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}

            {r.recent.length > 0 && (
              <Section title="Latest requests">
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>When</th><th>Person</th><th>Studio</th><th>Type</th><th className="num">Tokens</th><th className="num">Time</th><th>Result</th></tr></thead>
                    <tbody>
                      {r.recent.map((x, i) => (
                        <tr key={`${x.at}-${i}`}>
                          <td className="small">{when(x.at)}</td>
                          <td>{x.name || '—'}{x.role && <span className="small muted"> · {ROLE[x.role] ?? x.role}</span>}</td>
                          <td>{x.salonName || '—'}</td>
                          <td>{x.purpose === 'TEST' ? 'Key test' : 'Consultation'}</td>
                          <td className="num">{tokens(x.totalTokens)}</td>
                          <td className="num">{x.durationMs == null ? '—' : `${(x.durationMs / 1000).toFixed(1)}s`}</td>
                          <td>{x.success ? <Pill tone="ok">OK</Pill> : <span title={x.error ?? ''}><Pill tone="danger">Failed</Pill></span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}
          </div>
        )}
      </Load>
    </div>
  );
}

/** Platform dashboard: the last 30 days of AI use at a glance, with a link to the full page. */
export function AiUsageSummary() {
  const q = useAiUsage(30);
  const r = q.data;
  return (
    <Section title="AI usage" action={<Link className="btn btn-text btn-sm" to="/app/ai-usage">Details <ChevronRight size={16} /></Link>}>
      {q.isLoading ? null : !r ? (
        <Card><p className="small muted">AI usage couldn't be loaded.</p></Card>
      ) : (
        <div className="stack" style={{ gap: 12 }} id="platform-ai-usage">
          <div className="grid-4">
            <Stat label="AI requests (30 days)" value={nf.format(r.totals.calls)} hint={`${tokens(r.totals.totalTokens)} tokens${r.totals.failed ? ` · ${r.totals.failed} failed` : ''}`} />
            <Stat label="Charged to studios" value={r.prices.charging ? money(r.totals.charged) : '—'} hint={r.prices.charging ? `${rate(r.prices.perAnalysis)} per analysis` : 'Price not set'} />
            <Stat label="Estimated cost" value={r.prices.set ? money(r.totals.estimatedCost) : '—'} hint={r.prices.set ? undefined : 'Prices not set'} />
            <Stat label="Top user" value={r.byUser[0]?.name || '—'} hint={r.byUser[0] ? `${nf.format(r.byUser[0].calls)} analyses · ${tokens(r.byUser[0].totalTokens)} tokens` : undefined} />
          </div>
        </div>
      )}
    </Section>
  );
}
