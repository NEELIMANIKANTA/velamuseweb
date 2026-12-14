import { useMemo, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileText, Lock, NotebookPen, Printer, Sparkles } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addDays, dateTime, longDate, monthShort, parseYmd } from '@/lib/format';
import { Card, Empty, ErrorState, PageHeader, Section, Spinner, Stat } from '@/components/ui';
import { BackLink, QK } from './shared';
import { CheckInCard, RefreshAction, useCheckIns, useNextVisit } from './CheckIn';

interface Conflict {
  title?: string;
  severity?: string;
  desc?: string;
  action?: string;
}
interface BucketSummary {
  serviceToday?: string;
  targetShape?: string;
  maintenance?: string;
  atHomeRoutine?: string;
  roadmap?: string;
  investment?: string;
}
interface Consultation {
  id: string;
  clientName?: string;
  clientEmail?: string;
  salonId?: number | null;
  salonName?: string | null;
  stylistName?: string | null;
  service?: string | null;
  date?: string | null;
  time?: string | null;
  agreedFormula?: string | null;
  conflicts?: Conflict[] | null;
  summary?: BucketSummary | null;
  prescribedProducts?: string[] | null;
  status?: string | null;
  clientSummary?: string | null;
  stylistConclusion?: string | null;
  locked?: boolean;
  signedAt?: string | null;
  signedByName?: string | null;
  practice?: boolean;
  conflictResolutions?: { title?: string; severity?: string; outcome?: string; agreed?: string }[] | null;
  menCutDetails?: Record<string, unknown> | null;
  rollerSet?: { planned?: boolean; foam?: string | null; expectations?: string; declinedStatement?: string; clientAgreed?: boolean } | null;
  colorPlanned?: boolean;
  colorTargetLevel?: number | null;
  colorZones?: { zone?: number; name?: string; level?: number | null }[] | null;
  applicationOrder?: string | null;
  testPiece?: { required?: boolean; done?: boolean; result?: string; skippedReason?: string } | null;
}
interface SignatureRecord {
  signedAt?: string | null;
  signedByName?: string | null;
  clientSignerName?: string | null;
  consentVersion?: string | null;
  photoConsent?: boolean;
  contentHash?: string | null;
  clientSignature?: string | null;
  stylistSignature?: string | null;
}
interface Amendment {
  id?: number | string;
  createdAt?: string | null;
  authorName?: string | null;
  reason?: string | null;
  changes?: Record<string, unknown> | null;
}

// Old sample records the mobile app also hides.
const DEMO_EMAILS = new Set(['elena.vance@example.com', 'priya.sharma@example.com', 'elena.rostova@example.com', 'marcus.s@example.com', 'elena.r@example.com']);
const DEMO_NAMES = new Set(['Elena Rostova', 'Marcus Sterling', 'Sophia Laurent', 'Liam Gallagher', 'Amara Okafor', 'Lucas Vance']);
const OUTCOME: Record<string, string> = {
  RECOMMENDED: 'Agreed to the recommended plan', ALTERNATIVE: 'Chose an alternative', ACCEPTED_RISK: 'Accepts the risk',
};
const TEST_PIECE: Record<string, string> = {
  'lifted as expected': 'The test strand lifted as expected.',
  'uneven lift': 'The test strand lifted unevenly. We adjust the formula and test again.',
  'damage or breakage': "The test strand was damaged. We won't use this formula.",
  'skin or scalp reaction': "Your skin or scalp reacted. We won't use this product.",
};

/** The color plan in plain words: each zone's level to the target, the order, and the test piece. */
function colorPlanLines(c: Consultation): string[] {
  if (c.colorPlanned !== true) return [];
  const target = typeof c.colorTargetLevel === 'number' ? c.colorTargetLevel : null;
  const tp = c.testPiece;
  const result = (tp?.result ?? '').trim();
  const testPiece = tp?.skippedReason?.trim() ? `Skipped (${tp.skippedReason.trim()})`
    : result ? TEST_PIECE[result.toLowerCase()] ?? result
      : tp?.done ? 'Done' : tp?.required ? 'Needed before color' : 'Not needed';
  return [
    `Target level: ${target ?? 'Not set'}`,
    ...(c.colorZones ?? []).filter((z) => z && z.name).map((z) =>
      `${z.name}: ${typeof z.level === 'number' ? `level ${z.level}` : 'level not set'}${target != null ? ` → ${target}` : ''}`),
    c.applicationOrder ? `Application order: ${c.applicationOrder}` : '',
    `Test piece: ${testPiece}`,
  ].filter(Boolean);
}
const CUT_ROWS: [string, string][] = [
  ['guardSides', 'Sides (guard)'], ['guardBack', 'Back (guard)'], ['guardTop', 'Top (guard)'], ['fadeHeight', 'Fade height'],
  ['fadeStart', 'Fade starts'], ['neckline', 'Neckline'], ['topLengthInches', 'Length on top'], ['notes', 'Notes'],
];
// Practice consultations with sample clients never belong in a client's journey.
const notDemo = (c: Consultation) =>
  c.practice !== true && !c.id.startsWith('VM-2026-894') && !c.id.startsWith('VM-2026-71') && !DEMO_EMAILS.has(c.clientEmail ?? '') && !DEMO_NAMES.has(c.clientName ?? '');

function visitDate(c: Consultation): Date {
  if (c.signedAt) {
    const d = new Date(/Z$|[+-]\d\d:\d\d$/.test(c.signedAt) ? c.signedAt : c.signedAt + 'Z');
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (c.date && /^\d{4}-\d{2}-\d{2}/.test(c.date)) return parseYmd(c.date.slice(0, 10));
  return new Date(0);
}

/** "Salon visit every 8–10 weeks" -> 8 weeks after the last visit. Null if it can't be read. */
function nextVisit(last: Consultation): Date | null {
  const text = `${last.summary?.maintenance ?? ''} ${last.agreedFormula ?? ''}`.toLowerCase();
  const m = /(\d+)\s*(?:[–-]\s*\d+\s*)?(week|wk|month)/.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  const days = m[2].startsWith('month') ? n * 30 : n * 7;
  if (days <= 0 || days > 400) return null;
  return addDays(visitDate(last), days);
}

const md = (d: Date) => `${monthShort(d)} ${d.getDate()}`;

function useJourney() {
  const { user } = useAuth();
  const email = (user?.email ?? '').trim().toLowerCase();
  return useQuery({
    queryKey: [...QK.journey, email],
    queryFn: async () => {
      const list = await api.get<Consultation[]>(`/consultations?clientEmail=${encodeURIComponent(email)}`);
      return list.filter(notDemo).sort((a, b) => visitDate(b).getTime() - visitDate(a).getTime());
    },
    enabled: !!email,
  });
}

/** Journey tab: every consultation, the agreed plan, the at-home routine and the signed record. */
export default function ClientJourney() {
  const navigate = useNavigate();
  const q = useJourney();
  const visits = useMemo(() => q.data ?? [], [q.data]);
  const last = visits[0];
  const checkIns = useCheckIns();
  const plan = useNextVisit();
  // The server's date (from the signed plan) when there is one; else read from the last visit.
  const next = plan.data?.dueDate ? parseYmd(plan.data.dueDate) : last ? nextVisit(last) : null;

  return (
    <div style={{ maxWidth: 900 }}>
      <PageHeader title="My Hair Journey" sub="Every consultation, the plan you agreed with your stylist, and your at-home routine." />
      {(checkIns.data ?? []).length > 0 && (
        <div className="stack" style={{ marginBottom: 16 }}>
          {checkIns.data!.map((c) => <CheckInCard key={c.id} item={c} />)}
        </div>
      )}
      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorState error="Could not load your hair journey." onRetry={() => q.refetch()} />
      ) : visits.length === 0 ? (
        <Empty icon={<Sparkles size={40} />} title="No consultations yet" message="After your first visit, your plan and aftercare will appear here." />
      ) : (
        <>
          <div className="grid-3">
            <Stat label="Visits" value={visits.length} />
            <Stat label="Last visit" value={md(visitDate(last))} />
            <Stat label="Next visit due" value={next ? md(next) : '—'} hint={next && next.getTime() < Date.now() ? 'Time to book' : undefined} />
          </div>
          <div style={{ marginTop: 12 }}><RefreshAction next={plan.data} /></div>
          <div className="stack" style={{ marginTop: 20 }}>
            {visits.map((c) => (
              <Card key={c.id} onClick={() => navigate(`/app/journey/${encodeURIComponent(c.id)}`)}>
                <div className="row">
                  <div className="grow">
                    <p className="bold">{c.service || 'Hair service'}</p>
                    <p className="small muted">{[longDate(c.date), c.salonName].filter(Boolean).join(' • ')}</p>
                    {(c.signedByName || c.stylistName) && <p className="small muted">with {c.signedByName ?? c.stylistName}</p>}
                    <div style={{ marginTop: 6 }}>
                      <SignedBadge c={c} />
                    </div>
                    {c.clientSummary && (
                      <p className="small" style={{ marginTop: 8, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {c.clientSummary}
                      </p>
                    )}
                  </div>
                  <ChevronRight size={20} aria-hidden="true" />
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Status with an icon and words, never color alone. */
function SignedBadge({ c }: { c: Consultation }) {
  const signed = !!c.locked;
  return (
    <span className="row tiny bold" style={{ gap: 4, color: signed ? 'var(--ok-text)' : 'var(--muted)' }}>
      {signed ? <Lock size={14} aria-hidden="true" /> : <NotebookPen size={14} aria-hidden="true" />}
      {signed ? `Signed${c.signedAt ? ` ${longDate(c.signedAt)}` : ''}` : 'Not signed'}
    </span>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="cl-sec-title">{title}</p>
      <div className="cl-pre">{children}</div>
    </div>
  );
}

/** One consultation (the client's copy): the plan, aftercare, and the signed record. */
export function JourneyRecord() {
  const { id } = useParams();
  const navigate = useNavigate();
  const q = useJourney();
  const c = (q.data ?? []).find((x) => x.id === id);

  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorState error="Could not load your hair journey." onRetry={() => q.refetch()} />;
  if (!c) {
    return (
      <>
        <BackLink to="/app/journey" />
        <Empty title="Record not found" message="This consultation isn't in your hair journey." />
      </>
    );
  }
  const b = c.summary;
  const blocks: [string, ReactNode][] = [];
  if (c.clientSummary) blocks.push(['What we agreed', c.clientSummary]);
  if (c.agreedFormula) blocks.push(['Formula & technique', c.agreedFormula]);
  if (b?.atHomeRoutine) blocks.push(['Your at-home routine', b.atHomeRoutine]);
  if (b?.maintenance) blocks.push(['Maintenance', b.maintenance]);
  if (b?.roadmap) blocks.push(['Longer-term plan', b.roadmap]);
  if (c.prescribedProducts?.length) blocks.push(['Recommended products', c.prescribedProducts.map((p) => `• ${p}`).join('\n')]);
  const agreed = (c.conflictResolutions ?? []).filter((r) => r && r.title);
  if (agreed.length)
    blocks.push(['What we agreed', agreed.map((r) => `• ${r.title}: ${OUTCOME[r.outcome ?? ''] ?? r.outcome ?? ''}${r.agreed?.trim() ? ` (${r.agreed.trim()})` : ''}`).join('\n')]);
  const cut = c.menCutDetails;
  if (cut && typeof cut === 'object') {
    const rows = CUT_ROWS.map(([k, label]) => {
      const v = cut[k];
      const txt = v == null || v === '' ? '' : k === 'topLengthInches' ? `${v} in` : String(v).trim();
      return txt ? `${label}: ${txt}` : '';
    }).filter(Boolean);
    if (rows.length) blocks.push(['Your cut', rows.join('\n')]);
  }
  const color = colorPlanLines(c);
  if (color.length) blocks.push(['Your color plan', color.join('\n')]);
  const roller = c.rollerSet;
  if (roller && roller.planned !== false) {
    const lines = [
      `Setting foam: ${roller.foam === 'YES' ? 'You agreed' : roller.foam === 'NO' ? 'You chose not to use it' : 'Not decided'}`,
      roller.expectations ? `What to expect: ${roller.expectations}` : '',
      roller.foam === 'NO' && roller.declinedStatement ? `"${roller.declinedStatement}"` : '',
    ].filter(Boolean);
    blocks.push(['Roller set', lines.join('\n')]);
  }
  if (c.conflicts?.length)
    blocks.push(['Risks we talked about', c.conflicts.map((x) => `• ${x.title ?? ''} (${x.severity ?? ''}): ${x.action ?? ''}`).join('\n')]);
  if (c.stylistConclusion) blocks.push(["Stylist's notes after the service", c.stylistConclusion]);

  return (
    <>
      <BackLink to="/app/journey" label="Hair journey" />
      <PageHeader
        eyebrow="Consultation"
        title={c.service || 'Hair service'}
        sub={[longDate(c.date), c.salonName, c.signedByName || c.stylistName ? `with ${c.signedByName ?? c.stylistName}` : null].filter(Boolean).join(' • ')}
        actions={
          <div className="row" style={{ gap: 8 }}>
            {c.locked && <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/app/consult/${encodeURIComponent(c.id)}/summary`)}><Printer size={16} /> Print or PDF</button>}
            <SignedBadge c={c} />
          </div>
        }
      />
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          {blocks.length ? (
            <div className="stack-lg">
              {blocks.map(([t, body]) => (
                <Block key={t} title={t}>{body}</Block>
              ))}
            </div>
          ) : (
            <p className="muted">Nothing was written down for this visit yet.</p>
          )}
        </Card>
        {c.locked ? <SignedRecord c={c} /> : (
          <Card className="warm">
            <p className="row bold"><NotebookPen size={18} aria-hidden="true" /> Not signed yet</p>
            <p className="small muted" style={{ marginTop: 6 }}>The signed record appears here once you and your stylist sign the consultation.</p>
          </Card>
        )}
      </div>
    </>
  );
}

function sigSrc(b64?: string | null): string | null {
  if (!b64) return null;
  return b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`;
}

/** The signed record: signatures, time, consent version, fingerprint and amendments. */
function SignedRecord({ c }: { c: Consultation }) {
  const sigQ = useQuery({
    queryKey: ['client', 'journey', 'signature', c.id],
    queryFn: () => api.get<SignatureRecord>(`/consultations/${encodeURIComponent(c.id)}/signature`),
  });
  const amQ = useQuery({
    queryKey: ['client', 'journey', 'amendments', c.id],
    queryFn: () => api.get<Amendment[]>(`/consultations/${encodeURIComponent(c.id)}/amendments`),
  });
  const err = sigQ.error ?? amQ.error;
  const sig = sigQ.data;
  const amendments = amQ.data ?? [];

  const kv = (k: string, v: ReactNode) => (
    <div className="cl-kv">
      <span className="small muted">{k}</span>
      <span className="v small">{v}</span>
    </div>
  );
  const image = (b64: string | null | undefined, label: string) => {
    const src = sigSrc(b64);
    return src ? (
      <div className="cl-sig"><img src={src} alt={label} /></div>
    ) : (
      <p className="small">-</p>
    );
  };

  return (
    <Card>
      <h2 className="row" style={{ fontSize: 20 }}><FileText size={20} aria-hidden="true" /> Signed consultation record</h2>
      <p className="small muted" style={{ marginTop: 4 }}>{[c.service, c.salonName].filter(Boolean).join(' • ')}</p>
      {sigQ.isLoading || amQ.isLoading ? (
        <Spinner />
      ) : err ? (
        <p style={{ marginTop: 12 }}>{errorText(err) || 'Could not load the signed record.'}</p>
      ) : (
        <>
          <div style={{ marginTop: 12 }}>
            {kv('Signed', sig?.signedAt ? dateTime(sig.signedAt) : '-')}
            {kv('Client', sig?.clientSignerName ?? '-')}
            {kv('Professional', sig?.signedByName ?? '-')}
            {kv('Photos shared with AI', sig?.photoConsent ? 'Yes' : 'No')}
            {kv('Consent wording', sig?.consentVersion ?? '-')}
            {kv('Record fingerprint', <code style={{ fontSize: 12 }}>{sig?.contentHash ?? '-'}</code>)}
          </div>
          <div className="grid-2" style={{ marginTop: 14 }}>
            <div>
              <p className="tiny muted" style={{ marginBottom: 4 }}>Client signature</p>
              {image(sig?.clientSignature, 'Client signature')}
            </div>
            <div>
              <p className="tiny muted" style={{ marginBottom: 4 }}>Professional signature</p>
              {image(sig?.stylistSignature, 'Professional signature')}
            </div>
          </div>
          <Section title="Amendments" count={amendments.length}>
            {amendments.length === 0 ? (
              <p className="small muted">No changes since signing.</p>
            ) : (
              <div className="stack">
                {amendments.map((am, i) => {
                  const changes = am.changes ? Object.entries(am.changes).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') : '';
                  return (
                    <Card key={am.id ?? i} className="warm tight">
                      <p className="tiny muted">{[am.createdAt ? dateTime(am.createdAt) : '', am.authorName ?? ''].filter(Boolean).join(' • ')}</p>
                      <p className="bold small" style={{ marginTop: 4 }}>{am.reason}</p>
                      {changes && <p className="tiny cl-pre" style={{ marginTop: 4 }}>{changes}</p>}
                    </Card>
                  );
                })}
              </div>
            )}
          </Section>
          <p className="tiny muted" style={{ marginTop: 16 }}>You can ask the salon for a paper or PDF copy of this record at any time.</p>
        </>
      )}
    </Card>
  );
}
