import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle, Armchair, Bot, CalendarDays, CheckCircle2, ChevronRight, Clock, FileClock, LayoutGrid, MapPin, MoreHorizontal, Plane, RefreshCw,
  GraduationCap, ListTree, Scissors, Store, CreditCard, BadgeDollarSign,
  Package, ToggleRight,
} from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { time12 } from '@/lib/format';
import { Avatar, Card, Empty, PageHeader, Pill, Section, Spinner } from '@/components/ui';
import {
  clientLabel, scrubPaths, storageLabel, todayIn, TYPE_LABEL, useChairCounts, useSalons,
  type AiConfig, type ConsultationLite, type SalonRow, type StorageHealth,
} from './shared';
import { AiUsageSummary } from './AiUsage';
import './admin.css';

/** Admin "Platform" tab: system status, salons, today's consultations per salon, and shortcuts. */
export default function AdminHome() {
  const backend = useQuery({ queryKey: ['admin', 'backend'], queryFn: () => api.get('/auth/me').then(() => true), retry: false });
  const ai = useQuery({ queryKey: ['admin', 'ai-config'], queryFn: () => api.get<AiConfig>('/ai/config'), retry: false });
  const storage = useQuery({
    queryKey: ['admin', 'storage-health'],
    queryFn: () => api.get<StorageHealth>('/academy/storage/health').catch((e) => ({ ok: false, error: errorText(e) }) as StorageHealth),
    retry: false,
  });
  const salons = useSalons();

  const backendUp = backend.isLoading ? null : backend.isSuccess;
  const aiReady = ai.isLoading ? null : !!(ai.data && (ai.data.hasGeminiKey || ai.data.hasOpenAiKey));
  const st = storage.data;
  const storageOk = storage.isLoading ? null : st?.ok === true;
  const list = salons.data ?? [];
  const activeCount = list.filter((s) => s.active).length;
  const loading = backend.isLoading || ai.isLoading || storage.isLoading || salons.isLoading;
  const allOk = backendUp === true && aiReady === true && storageOk === true;

  function refresh() {
    backend.refetch();
    ai.refetch();
    storage.refetch();
    salons.refetch();
  }

  return (
    <>
      <PageHeader eyebrow="Admin" title="Platform"
        actions={<button className="btn btn-ghost btn-sm" onClick={refresh}><RefreshCw size={16} /> Refresh</button>} />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          <div className="row between wrap">
            <h2 style={{ fontSize: 20 }}>System status</h2>
            {!loading && <Pill tone={allOk ? 'ok' : 'warn'}>{allOk ? 'All working' : 'Needs attention'}</Pill>}
          </div>
          <div style={{ marginTop: 6 }}>
            <StatusRow label="Backend" ok={backendUp} good="Up" bad="Unreachable" />
            <StatusRow label="AI provider" ok={aiReady} good="Key set" bad="No key" />
            <StatusRow label="Video storage" ok={storageOk} good="Working" bad="Not working" />
            {st && (
              <p className={`adm-status-note ${storageOk ? '' : 'bad'}`}>
                {storageOk
                  ? `${storageLabel(st.store)} · test file saved and read in ${st.millis} ms · max ${st.maxUploadMb} MB per video`
                  : `${st.store ? storageLabel(st.store) : 'Storage'}: ${scrubPaths(st.error) || 'unknown error'}`}
              </p>
            )}
            <StatusRow label="Salons" ok={salons.isLoading ? null : list.length > 0} good={`${activeCount} active`} bad="None yet" />
          </div>
        </Card>

        <div>
          <div className="section-title" style={{ marginTop: 0 }}>
            <h2>Salons{!salons.isLoading && <span className="count">{list.length}</span>}</h2>
            <Link className="btn btn-text btn-sm" to="/app/salons">Manage</Link>
          </div>
          {salons.isLoading ? (
            <Spinner />
          ) : list.length === 0 ? (
            <Card><Empty icon={<Store size={36} />} title="No salons yet" action={<Link className="btn btn-primary btn-sm" to="/app/salons/new">Add salon</Link>} /></Card>
          ) : (
            <Card style={{ paddingTop: 4, paddingBottom: 4 }}>
              <div className="list">
                {list.map((s) => (
                  <Link key={s.salonId} to={`/app/salons/${s.salonId}`} className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                    <Store size={20} style={{ color: 'var(--bronze)', flex: '0 0 auto' }} aria-hidden="true" />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <p className="bold ellipsis">{s.name}</p>
                      {s.address && <p className="small muted ellipsis">{s.address}</p>}
                    </div>
                    {!s.active && <Pill tone="danger">Inactive</Pill>}
                    <ChevronRight size={18} className="muted" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <AiUsageSummary />

      <BranchConsultations salons={salons.data} salonsLoading={salons.isLoading} />

      <Section title="Manage">
        <div className="adm-tiles">
          {AREAS.map((a) => (
            <Link key={a.to} to={a.to} className="adm-tile">
              <span className="ico" aria-hidden="true">{a.icon}</span>
              <span style={{ minWidth: 0 }}>
                <span className="t" style={{ display: 'block' }}>{a.title}</span>
                <span className="s" style={{ display: 'block' }}>{a.subtitle}</span>
              </span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}

const AREAS: { icon: ReactNode; title: string; subtitle: string; to: string }[] = [
  { icon: <Store size={20} />, title: 'Salons', subtitle: 'Add and edit branches', to: '/app/salons' },
  { icon: <Clock size={20} />, title: 'Hours & chairs', subtitle: 'Per salon', to: '/app/hours' },
  { icon: <Plane size={20} />, title: 'Leave requests', subtitle: 'All salons', to: '/app/approvals' },
  { icon: <Scissors size={20} />, title: 'Services', subtitle: 'Menu for every salon', to: '/app/services' },
  { icon: <CalendarDays size={20} />, title: 'Bookings', subtitle: 'All salons', to: '/app/bookings' },
  { icon: <GraduationCap size={20} />, title: 'Academy', subtitle: 'Lessons and grading', to: '/app/academy' },
  { icon: <Bot size={20} />, title: 'AI settings', subtitle: 'Provider, keys, on/off', to: '/app/ai' },
  { icon: <ToggleRight size={20} />, title: 'Features', subtitle: 'Booking, reviews, discovery, practice', to: '/app/features' },
  { icon: <ListTree size={20} />, title: 'Consultation questions', subtitle: 'Choices in steps 1 to 6', to: '/app/consult-options' },
  { icon: <Package size={20} />, title: 'Product lines', subtitle: 'Brands each salon uses', to: '/app/product-lines' },
  { icon: <CreditCard size={20} />, title: 'Payments', subtitle: 'Stripe keys, studio deposits', to: '/app/payments' },
  { icon: <BadgeDollarSign size={20} />, title: 'Plans & subscriptions', subtitle: 'Plans, who has one', to: '/app/plans' },
  { icon: <FileClock size={20} />, title: 'Audit log', subtitle: 'Who did what', to: '/app/audit' },
  { icon: <LayoutGrid size={20} />, title: 'More tools', subtitle: 'Categories, app versions, storage', to: '/app/tools' },
];

function StatusRow({ label, ok, good, bad }: { label: string; ok: boolean | null; good: string; bad: string }) {
  const Icon = ok == null ? MoreHorizontal : ok ? CheckCircle2 : AlertCircle;
  return (
    <div className="adm-status">
      <Icon size={20} className={ok == null ? 'wait' : ok ? 'ok' : 'bad'} aria-hidden="true" />
      <span className="lbl">{label}</span>
      <span className={`val ${ok === false ? 'bad' : ''}`}>{ok == null ? 'Checking…' : ok ? good : bad}</span>
    </div>
  );
}

// ------------------------------------------------------------------ today's consultations per salon

function BranchConsultations({ salons, salonsLoading }: { salons?: SalonRow[]; salonsLoading: boolean }) {
  const navigate = useNavigate();
  const cases = useQuery({ queryKey: ['admin', 'consultations'], queryFn: () => api.get<ConsultationLite[]>('/consultations') });
  const chairs = useChairCounts(salons);
  const list = salons ?? [];

  // "Today" is each salon's own local date; consultations without a salon id match by name (same rule as the app).
  const bySalon = new Map<number, ConsultationLite[]>();
  for (const s of list) {
    const day = todayIn(s.timeZone);
    bySalon.set(
      s.salonId,
      (cases.data ?? []).filter(
        (c) => c.date === day && (c.salonId != null ? c.salonId === s.salonId : (c.salonName ?? '').trim().toLowerCase() === s.name.trim().toLowerCase()),
      ),
    );
  }
  const today = [...bySalon.values()].flat();
  const totalChairs = Object.values(chairs.data ?? {}).reduce((a, b) => a + b, 0);
  const done = today.filter((c) => c.status === 'Completed').length;
  const inProgress = today.filter((c) => c.status === 'In Progress').length;
  const loading = salonsLoading || cases.isLoading;

  return (
    <Section
      title="Today's consultations by salon"
      action={
        <button className="btn btn-text btn-sm" onClick={() => { cases.refetch(); chairs.refetch(); }} aria-label="Refresh salon data">
          <RefreshCw size={15} /> Refresh
        </button>
      }
    >
      <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>Activity and consultation volumes across all salon locations.</p>
      <div className="adm-stats">
        <MiniStat label="Today consultations" value={loading ? '…' : today.length} hint="Across all branches" />
        <MiniStat label="Active studios" value={`${list.filter((s) => s.active).length} / ${list.length}`} hint="Locations operating" />
        <MiniStat label="Network chairs" value={chairs.isLoading ? '…' : totalChairs} hint="Styling stations ready" />
        <MiniStat label="Status breakdown" value={`${done} Done`} hint={`${inProgress} In Progress`} />
      </div>

      {cases.error && <p className="small" style={{ color: 'var(--danger-text)', marginTop: 12 }}>Couldn't load consultations: {errorText(cases.error)}</p>}

      <div style={{ marginTop: 14 }}>
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <Card>
            <Empty icon={<Store size={36} />} title="No salons registered" message="Add salons in Salons to start tracking consultations by salon."
              action={<button className="btn btn-primary btn-sm" onClick={() => navigate('/app/salons/new')}>Add salon</button>} />
          </Card>
        ) : (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            {list.map((s) => (
              <BranchCard key={s.salonId} salon={s} cases={bySalon.get(s.salonId) ?? []} chairs={chairs.data?.[s.salonId] ?? 6} />
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: ReactNode; hint: string }) {
  return (
    <Card className="tight">
      <div className="stat">
        <span className="label">{label}</span>
        <span className="value num" style={{ fontSize: 24 }}>{value}</span>
        <span className="hint">{hint}</span>
      </div>
    </Card>
  );
}

function BranchCard({ salon, cases, chairs }: { salon: SalonRow; cases: ConsultationLite[]; chairs: number }) {
  const done = cases.filter((c) => c.status === 'Completed').length;
  const inProgress = cases.filter((c) => c.status === 'In Progress').length;
  const review = cases.filter((c) => c.status === 'Needs Clarification').length;
  const type = (salon.salonType || 'SALON').toUpperCase();
  return (
    <Card>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone={type === 'ACADEMY' ? 'info' : type === 'HYBRID' ? 'warn' : 'ok'}>{TYPE_LABEL[type] ?? type}</Pill>
          <span className="tiny muted">Branch #{salon.salonId}</span>
          <Pill tone={salon.active ? 'ok' : 'neutral'}>{salon.active ? 'Active' : 'Inactive'}</Pill>
        </div>
        <Pill tone="neutral"><Armchair size={13} aria-hidden="true" /> {chairs} chairs</Pill>
      </div>
      <h3 style={{ fontSize: 18, marginTop: 10 }}>{salon.name}</h3>
      {salon.address && (
        <p className="small muted row" style={{ gap: 4, marginTop: 2 }}>
          <MapPin size={13} aria-hidden="true" style={{ flex: '0 0 auto' }} /> <span className="ellipsis">{salon.address}</span>
        </p>
      )}

      <div className="adm-box row between wrap" style={{ marginTop: 12, gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="num" style={{ font: '800 24px var(--ui)', color: cases.length ? 'var(--bronze)' : 'var(--ink)' }}>{cases.length}</span>
          <div>
            <p className="tiny bold" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{cases.length === 1 ? 'Consultation' : 'Consultations'}</p>
            <p className="tiny muted">Conducted today</p>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone="ok">{done} Done</Pill>
          {inProgress > 0 && <Pill tone="info">{inProgress} In Progress</Pill>}
          {review > 0 && <Pill tone="warn">{review} Review</Pill>}
        </div>
      </div>

      {cases.length > 0 ? (
        <div style={{ marginTop: 10 }}>
          <p className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Today's clients at this salon</p>
          {cases.slice(0, 4).map((c) => (
            <div key={c.id} className="adm-mini">
              <Avatar name={clientLabel(c)} size={26} />
              <div className="grow" style={{ minWidth: 0 }}>
                <p className="small bold ellipsis">
                  {clientLabel(c)}
                  {c.assignedChairNumber != null && <span className="tiny muted" style={{ marginLeft: 6 }}>Chair #{c.assignedChairNumber}</span>}
                </p>
                <p className="tiny muted ellipsis">{c.service ?? 'Consultation'}{c.stylistName ? ` · Stylist: ${c.stylistName}` : ''}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p className="tiny bold">{time12(c.time)}</p>
                {c.status && <Pill tone={c.status === 'Completed' ? 'ok' : c.status === 'Needs Clarification' ? 'warn' : 'info'}>{c.status}</Pill>}
              </div>
            </div>
          ))}
          {cases.length > 4 && <p className="tiny muted" style={{ marginTop: 6, fontStyle: 'italic' }}>+ {cases.length - 4} more consultations today at this salon</p>}
        </div>
      ) : (
        <p className="small muted row-top" style={{ marginTop: 10, gap: 6 }}>
          <CheckCircle2 size={15} style={{ color: 'var(--ok)', flex: '0 0 auto', marginTop: 2 }} aria-hidden="true" />
          <span>No consultations logged at this salon today yet. All {chairs} styling stations are ready.</span>
        </p>
      )}

      <hr className="sep" style={{ margin: '14px 0 10px' }} />
      <div className="row between wrap">
        <span className="small muted">{salon.memberCount ?? 0} assigned members</span>
        <Link className="btn btn-text btn-sm" to={`/app/salons/${salon.salonId}`}>Manage <ChevronRight size={15} /></Link>
      </div>
    </Card>
  );
}
