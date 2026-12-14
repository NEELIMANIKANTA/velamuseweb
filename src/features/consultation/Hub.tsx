import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Armchair, CalendarDays, CheckCircle2, ClipboardList, FlaskConical, RefreshCw, Sparkles, UserPlus, Verified } from 'lucide-react';
import { useFeatures, useSupervised } from '@/lib/features';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usd } from '@/lib/format';
import { Avatar, Card, Confirm, Empty, ErrorState, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { chairGrid, consultApi, listDrafts, openChair, saveDraft } from './data';
import { PRACTICE_CASES, practiceState, type PracticeCase } from './practice';
import {
  displayClientName, formattedDate, formattedTime, isSameDay, stationSeconds, timerVerbose,
  type CaseRecord, type ChairStation,
} from './model';
import { SupervisionQueue } from './Supervision';
import { PlanBanner } from '@/features/billing/shared';
import './consult.css';

type DateFilter = 'today' | 'yesterday' | 'pick' | 'all';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const calendarDate = (d: Date) => `${DAY[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Stylist "Clients", student "Consult" and manager "Consultations": the consultation hub. */
export default function ConsultHub() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const salonId = user?.salonId ?? null;
  const isStudent = user?.activeRole === 'ROLE_STUDENT';
  const supervised = useSupervised();
  const features = useFeatures(user?.salonId);
  const canPractice = features.practiceMode && (isStudent || user?.activeRole === 'ROLE_STYLIST');
  const [practiceBusy, setPracticeBusy] = useState<string | null>(null);

  async function startPractice(c: PracticeCase) {
    if (!user) return;
    setPracticeBusy(c.id);
    let services: Awaited<ReturnType<typeof consultApi.services>> = [];
    try {
      services = await consultApi.services(salonId);
    } catch {
      /* no services: the flow uses its default service */
    }
    const st = practiceState(c, {
      stylist: { userId: user.userId, fullName: user.fullName, salonId: user.salonId, salonName: user.salonName },
      services,
      student: supervised,
    });
    saveDraft(st);
    setPracticeBusy(null);
    nav(`/app/consult/${encodeURIComponent(st.caseId)}/edit`);
  }

  const cases = useQuery({ queryKey: ['consult', 'list', salonId], queryFn: () => consultApi.list(salonId) });
  const chairs = useQuery({ queryKey: ['consult', 'chairs', salonId], queryFn: () => chairGrid(salonId) });

  const [filter, setFilter] = useState<DateFilter>('today');
  const [picked, setPicked] = useState<Date>(new Date());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [freeChair, setFreeChair] = useState<ChairStation | null>(null);
  const [, tick] = useState(0);

  const active = useMemo(() => (chairs.data ?? []).filter((s) => s.isChairActive), [chairs.data]);
  useEffect(() => {
    if (!active.length) return;
    const t = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, [active.length]);

  const drafts = useMemo(() => listDrafts().filter((d) => !d.isSignedAndLocked || d.isChairActive), []);

  const all = cases.data ?? [];
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const filtered = all.filter((c) =>
    filter === 'today' ? isSameDay(c, now) : filter === 'yesterday' ? isSameDay(c, yesterday) : filter === 'pick' ? isSameDay(c, picked) : true,
  );
  const todayCount = all.filter((c) => isSameDay(c, now)).length;
  const yesterdayCount = all.filter((c) => isSameDay(c, yesterday)).length;
  const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), maxPage);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const free = useMutation({
    mutationFn: (st: ChairStation) => consultApi.saveChair(openChair(st.chairNumber)),
    onSuccess: () => {
      toast('Chair is free for the next guest.');
      setFreeChair(null);
      qc.invalidateQueries({ queryKey: ['consult', 'chairs'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  function openStation(st: ChairStation) {
    const email = st.clientEmail.trim().toLowerCase();
    const draft = listDrafts().find((d) => d.isChairActive && d.assignedChairNumber === st.chairNumber && d.clientEmail.toLowerCase() === email);
    if (draft) return nav(`/app/consult/${encodeURIComponent(draft.caseId)}/edit?step=10`);
    const match = all.find((c) => (email ? (c.clientEmail ?? '').toLowerCase() === email : c.clientName === st.clientName) && c.service === st.service);
    if (match) return nav(`/app/consult/${encodeURIComponent(match.id)}/edit?step=10`);
    setFreeChair(st);
  }

  function refresh() {
    qc.invalidateQueries({ queryKey: ['consult'] });
  }

  const showing =
    filter === 'today' ? `Showing Today: ${calendarDate(now)}`
      : filter === 'yesterday' ? `Showing Yesterday: ${calendarDate(yesterday)}`
        : filter === 'pick' ? `Showing Picked Day: ${calendarDate(picked)}`
          : 'Showing All Historic Consultations';
  const emptyText =
    filter === 'today' ? 'No consultations completed today yet.'
      : filter === 'yesterday' ? 'No consultations recorded for yesterday.'
        : filter === 'pick' ? `No consultations found for ${calendarDate(picked)}.`
          : 'No consultations completed yet.';

  return (
    <>
      <PageHeader
        eyebrow={user?.salonName ?? 'Vela Flagship Atelier'}
        title="Consultation Hub"
        sub={<Pill tone="dark">1 stylist = 1 salon</Pill>}
        actions={<button className="btn btn-ghost btn-sm" onClick={refresh}><RefreshCw size={16} /> Refresh</button>}
      />
      <PlanBanner />
      <div className="stack-lg">
        {!supervised && <SupervisionQueue />}

        <div className="grid-2" style={{ alignItems: 'stretch' }}>
          <Card className="hero">
            <div className="row">
              <UserPlus size={22} />
              <div>
                <h3 style={{ fontSize: 19 }}>Walk-In Client Intake</h3>
                <p className="small muted">Global lookup or instant guest onboarding</p>
              </div>
            </div>
            <p className="small muted" style={{ margin: '12px 0 16px' }}>
              Search clients globally by Email or Phone. Onboard them to your salon roster and launch the 10-Screen VELA MUSE Consultation Flow.
            </p>
            <button className="btn btn-gold btn-block" onClick={() => nav('/app/consult/new')}>
              <Sparkles size={18} /> Start New Client Consultation
            </button>
          </Card>

          <Card>
            <div className="row">
              <Armchair size={22} color="var(--bronze)" />
              <div className="grow">
                <h3 style={{ fontSize: 19 }}>Active Chair Stations</h3>
                <p className="small muted">
                  {chairs.isLoading ? 'Loading…'
                    : active.length ? `${active.length} seated • ${displayClientName(active[0].clientName)} (${timerVerbose(stationSeconds(active[0]))})`
                      : 'All chairs ready for next guest'}
                </p>
              </div>
            </div>
            {active.length > 0 ? (
              <div className="list" style={{ marginTop: 8 }}>
                {active.map((st) => (
                  <div key={st.chairNumber} className="list-row between">
                    <div style={{ minWidth: 0 }}>
                      <p className="bold ellipsis">Chair {st.chairNumber} • {displayClientName(st.clientName)}</p>
                      <p className="tiny muted ellipsis">{st.service} • {st.stylistName}</p>
                    </div>
                    <div className="row" style={{ flex: '0 0 auto' }}>
                      <span className="small num bold">{timerVerbose(stationSeconds(st))}</span>
                      <button className="btn btn-ghost btn-sm" onClick={() => openStation(st)}>Open</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="small muted" style={{ marginTop: 12 }}>No clients are currently seated in a chair. Start a consultation first.</p>
            )}
          </Card>
        </div>

        {canPractice && (
          <Section title="Practice with a sample client">
            <p className="small muted" style={{ marginBottom: 10 }}>
              Go through the whole consultation with a made-up client. It works like a real one{supervised ? ' (your supervisor reviews it)' : ''}, but it is marked Practice and left out of salon numbers.
            </p>
            <div className="grid-2">
              {PRACTICE_CASES.map((c) => (
                <Card key={c.id}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <FlaskConical size={20} color="var(--bronze)" aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                    <div style={{ minWidth: 0 }}>
                      <p className="bold">{c.title}</p>
                      <p className="small muted">{c.summary}</p>
                    </div>
                  </div>
                  <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 12 }} disabled={!!practiceBusy} onClick={() => startPractice(c)}
                    aria-label={`Practice with ${c.title}`}>
                    {practiceBusy === c.id ? 'Starting…' : 'Practice'}
                  </button>
                </Card>
              ))}
            </div>
          </Section>
        )}

        {drafts.length > 0 && (
          <Section title="Unfinished on this device" count={drafts.length}>
            <div className="grid-auto">
              {drafts.map((d) => (
                <Card key={d.caseId} onClick={() => nav(`/app/consult/${encodeURIComponent(d.caseId)}/edit`)}>
                  <p className="bold ellipsis">{displayClientName(d.clientName, d.clientPhone)}</p>
                  <p className="small muted ellipsis">{d.serviceCategory} • #{d.caseId}</p>
                  <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
                    {d.isChairActive ? <Pill tone="info">On chair</Pill> : <Pill tone="warn">In progress</Pill>}
                    {d.practice && <Pill tone="info"><FlaskConical size={13} /> Practice</Pill>}
                    {d.supervisionStatus && <Pill tone={supervisionTone(d.supervisionStatus)}>{supervisionLabel(d.supervisionStatus)}</Pill>}
                  </div>
                </Card>
              ))}
            </div>
          </Section>
        )}

        <Section
          title="Completed consultation records"
          action={<span className="small muted">{filtered.length === 0 ? '0 records' : `Page ${safePage} of ${maxPage} (${filtered.length} total)`}</span>}
        >
          <div className="row wrap" style={{ gap: 8 }}>
            <div className="chips" role="group" aria-label="Day">
              <button className="chip" aria-pressed={filter === 'today'} onClick={() => { setFilter('today'); setPage(1); }}>Today ({todayCount})</button>
              <button className="chip" aria-pressed={filter === 'yesterday'} onClick={() => { setFilter('yesterday'); setPage(1); }}>Yesterday ({yesterdayCount})</button>
              <label className={`chip ${filter === 'pick' ? 'on' : ''}`}>
                <CalendarDays size={15} />
                <span className="sr-only">Pick a day</span>
                <input
                  type="date"
                  aria-label="Pick a consultation day"
                  value={ymdLocal(picked)}
                  min="2025-01-01"
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const [y, m, d] = e.target.value.split('-').map(Number);
                    setPicked(new Date(y, m - 1, d));
                    setFilter('pick');
                    setPage(1);
                  }}
                  style={{ border: 0, background: 'transparent', color: 'inherit', font: 'inherit', minHeight: 30, maxWidth: 150 }}
                />
              </label>
              <button className="chip" aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setPage(1); }}>All ({all.length})</button>
            </div>
          </div>
          <p className="small muted" style={{ margin: '10px 0' }}>{showing}</p>

          {cases.isLoading ? (
            <Spinner />
          ) : cases.error ? (
            <ErrorState error={errorText(cases.error)} onRetry={() => cases.refetch()} />
          ) : filtered.length === 0 ? (
            <Empty
              icon={<ClipboardList size={40} />}
              title={emptyText}
              message="Start your next client intake or use the calendar above to pick another day."
              action={filter !== 'today' ? <button className="btn btn-ghost btn-sm" onClick={() => { setFilter('today'); setPage(1); }}>Back to today</button> : undefined}
            />
          ) : (
            <>
              <div className="stack">
                {rows.map((c) => <CaseRow key={c.id} c={c} onOpen={() => nav(`/app/consult/${encodeURIComponent(c.id)}`)} />)}
              </div>
              <div className="cs-pager">
                <div className="row wrap">
                  <span className="small muted">
                    Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
                  </span>
                  <span className="small muted">Rows:</span>
                  <div className="segmented" role="group" aria-label="Rows per page">
                    {[5, 10, 20].map((n) => (
                      <button key={n} type="button" aria-pressed={pageSize === n} onClick={() => { setPageSize(n); setPage(1); }}>{n}</button>
                    ))}
                  </div>
                </div>
                {maxPage > 1 && (
                  <div className="row">
                    <button className="btn btn-ghost btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button>
                    <span className="small bold">Page {safePage} of {maxPage}</span>
                    <button className="btn btn-ghost btn-sm" disabled={safePage >= maxPage} onClick={() => setPage(safePage + 1)}>Next</button>
                  </div>
                )}
              </div>
            </>
          )}
        </Section>
      </div>

      <Confirm
        open={!!freeChair}
        title={freeChair ? `Chair ${freeChair.chairNumber}` : ''}
        message={freeChair ? `No consultation record was found for ${displayClientName(freeChair.clientName)} on this chair. Mark the chair free for the next guest?` : ''}
        confirm="Mark chair free"
        busy={free.isPending}
        onConfirm={() => freeChair && free.mutate(freeChair)}
        onClose={() => setFreeChair(null)}
      />
    </>
  );
}

export function supervisionLabel(s: string): string {
  return s === 'REQUESTED' ? 'Waiting for approval' : s === 'APPROVED' ? 'Approved' : s === 'REJECTED' ? 'Sent back' : s;
}

export function supervisionTone(s: string) {
  return s === 'APPROVED' ? ('ok' as const) : s === 'REJECTED' ? ('danger' as const) : ('warn' as const);
}

function CaseRow({ c, onOpen }: { c: CaseRecord; onOpen: () => void }) {
  const name = displayClientName(c.clientName, c.clientPhone);
  const clarity = c.clarityScore ?? 0;
  return (
    <Card onClick={onOpen}>
      <div className="cs-case-row">
        <Avatar name={name} size={44} />
        <div style={{ minWidth: 0 }}>
          <p className="bold ellipsis">{name}</p>
          <p className="small muted">
            {formattedDate(c.date)}{c.time ? ` at ${formattedTime(c.time)}` : ''} • {c.service} • {c.durationMinutes ?? 0}m duration • {usd(c.servicePrice ?? 0)}
          </p>
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
            {c.stylistConclusion ? (
              <Pill tone="ok"><Verified size={13} /> Stylist Conclusion Verified</Pill>
            ) : c.clientSummary ? (
              <Pill tone="info"><Sparkles size={13} /> AI Summary Generated</Pill>
            ) : null}
            {c.locked && <Pill tone="ok"><CheckCircle2 size={13} /> Signed</Pill>}
            {c.practice && <Pill tone="info"><FlaskConical size={13} /> Practice</Pill>}
            {c.supervisionStatus && <Pill tone={supervisionTone(c.supervisionStatus)}>{supervisionLabel(c.supervisionStatus)}</Pill>}
            {c.stylistName && <span className="tiny muted">{c.stylistName}</span>}
          </div>
        </div>
        <Pill tone={clarity >= 85 ? 'ok' : clarity >= 70 ? 'warn' : 'danger'}>{clarity}%</Pill>
      </div>
    </Card>
  );
}
