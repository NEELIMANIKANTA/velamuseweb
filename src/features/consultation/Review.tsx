// Supervisor reviews a student's consultation (StudentReviewScreen): correct the results, then approve or send back.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, EyeOff } from 'lucide-react';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, usd } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Section, Spinner, useToast } from '@/components/ui';
import { consultApi } from './data';
import { BUCKET_KEYS, type Buckets, type CaseRecord, type Supervision } from './model';
import { RiskItem } from './parts';
import { SendBackModal } from './Supervision';
import './consult.css';

const LABELS: Record<keyof Buckets, string> = {
  serviceToday: 'Service today', targetShape: 'Target look', maintenance: 'Maintenance', atHomeRoutine: 'At-home routine', roadmap: 'Roadmap', investment: 'Investment',
};

export default function ConsultReview() {
  const { id = '' } = useParams();
  const caseId = decodeURIComponent(id);
  const nav = useNavigate();
  const { user } = useAuth();
  const isStudent = user?.activeRole === 'ROLE_STUDENT' || user?.activeRole === 'ROLE_CLIENT';
  const q = useQuery({ queryKey: ['consult', 'supervision', caseId], queryFn: () => consultApi.supervision(caseId), enabled: !isStudent });
  if (isStudent) {
    return <Empty title="Supervisors only" message="Only a licensed stylist or the salon manager can supervise students."
      action={<button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}>Back to consultations</button>} />;
  }
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />;
  const item = q.data;
  if (!item) return null;
  if (item.status !== 'REQUESTED') {
    return (
      <Empty
        title="Nothing to review"
        message={item.status === 'APPROVED' ? `Already approved by ${item.supervisorName ?? 'a supervisor'}${item.decidedAt ? ` on ${dateTime(item.decidedAt)}` : ''}.`
          : item.status === 'REJECTED' ? `Sent back to the student${item.note ? `: ${item.note}` : '.'}` : 'There is no open approval request for this consultation.'}
        action={<button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}>Back to consultations</button>}
      />
    );
  }
  return <ReviewForm item={item} />;
}

function ReviewForm({ item }: { item: Supervision }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const c: CaseRecord = item.consultation ?? ({ id: item.id } as CaseRecord);
  const origConclusion = (c.stylistConclusion ?? c.clientSummary ?? '').toString();
  const origSummary: Partial<Buckets> = c.summary ?? {};
  const [formula, setFormula] = useState(c.agreedFormula ?? '');
  const [conclusion, setConclusion] = useState(origConclusion);
  const [notes, setNotes] = useState(c.notes ?? '');
  const [clarity, setClarity] = useState(Math.min(100, Math.max(0, Math.round(c.clarityScore ?? 0))));
  const [buckets, setBuckets] = useState<Record<keyof Buckets, string>>(() =>
    Object.fromEntries(BUCKET_KEYS.map((k) => [k, origSummary[k] ?? ''])) as Record<keyof Buckets, string>);
  const [sendBack, setSendBack] = useState(false);

  /** Only the fields the supervisor actually changed (the server keeps everything else). */
  function edited(): Record<string, unknown> {
    const orig = (v?: string | null) => (v ?? '').trim();
    const summary = Object.fromEntries(BUCKET_KEYS.map((k) => [k, buckets[k].trim()]));
    const summaryChanged = BUCKET_KEYS.some((k) => orig(origSummary[k]) !== summary[k]);
    return {
      id: c.id,
      ...(formula.trim() !== orig(c.agreedFormula) ? { agreedFormula: formula.trim() } : {}),
      ...(conclusion.trim() !== origConclusion.trim() ? { stylistConclusion: conclusion.trim() } : {}),
      ...(notes.trim() !== orig(c.notes) ? { notes: notes.trim() } : {}),
      ...(clarity !== Math.round(c.clarityScore ?? 0) ? { clarityScore: clarity } : {}),
      ...(summaryChanged ? { summary: { ...origSummary, ...summary } } : {}),
    };
  }

  const decide = useMutation({
    mutationFn: ({ approve, note }: { approve: boolean; note?: string }) => consultApi.decide(item.id, approve, note, approve ? edited() : undefined),
    onSuccess: (_, v) => {
      toast(v.approve ? 'Approved. The student can now go through the plan with the client.' : 'Sent back to the student.');
      qc.invalidateQueries({ queryKey: ['consult'] });
      nav('/app/consult');
    },
    onError: (e) => toast(errorText(e), true),
  });

  const conflicts = c.conflicts ?? [];
  return (
    <>
      <PageHeader
        eyebrow={`Student: ${item.requestedByName ?? '-'}`}
        title={c.clientName ?? item.clientName ?? 'Client'}
        sub={[c.service, c.servicePrice != null ? usd(c.servicePrice) : null].filter(Boolean).join(' · ')}
        actions={<button className="btn btn-ghost btn-sm" onClick={() => nav(-1)}><ArrowLeft size={16} /> Back</button>}
      />
      <div className="stack-lg" style={{ maxWidth: 860 }}>
        <Banner tone="info"><EyeOff size={18} /> The client sees this plan only after you approve. Correct anything below first.</Banner>

        <Section title="Risks found" count={conflicts.length}>
          {conflicts.length === 0 ? <p className="small muted">No risks flagged.</p> : (
            <div className="stack">{conflicts.map((x, i) => <RiskItem key={i} c={x} />)}</div>
          )}
        </Section>

        {c.imageAnalysisNotes && (
          <Section title="Photo analysis">
            <Card><p className="small">{c.imageAnalysisNotes}</p></Card>
          </Section>
        )}

        <Section title="Results (you can edit)">
          <Card>
            <div className="stack">
              <div>
                <div className="row between">
                  <label className="bold" htmlFor="rv-clarity">Clarity score</label>
                  <span className="bold num" style={{ fontSize: 20 }}>{clarity} / 100</span>
                </div>
                <input id="rv-clarity" className="cs-range" type="range" min={0} max={100} step={1} value={clarity} onChange={(e) => setClarity(Number(e.target.value))} />
              </div>
              <Field label="Agreed formula" htmlFor="rv-formula">
                <textarea id="rv-formula" className="textarea" rows={3} value={formula} onChange={(e) => setFormula(e.target.value)} />
              </Field>
              <Field label="What the client will read (summary)" htmlFor="rv-conclusion">
                <textarea id="rv-conclusion" className="textarea" rows={4} value={conclusion} onChange={(e) => setConclusion(e.target.value)} />
              </Field>
              <Field label="Notes for the chair" htmlFor="rv-notes">
                <textarea id="rv-notes" className="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </Card>
        </Section>

        <Section title="Shared plan">
          <Card>
            <div className="stack">
              {BUCKET_KEYS.map((k) => (
                <Field key={k} label={LABELS[k]} htmlFor={`rv-${k}`}>
                  <textarea id={`rv-${k}`} className="textarea" rows={2} value={buckets[k]} onChange={(e) => setBuckets((b) => ({ ...b, [k]: e.target.value }))} />
                </Field>
              ))}
            </div>
          </Card>
        </Section>

        <div className="grid-2">
          <button className="btn btn-ghost" disabled={decide.isPending} onClick={() => setSendBack(true)}>Send back</button>
          <button className="btn btn-primary" disabled={decide.isPending} onClick={() => decide.mutate({ approve: true })}>
            {decide.isPending ? 'Saving…' : 'Approve'}
          </button>
        </div>
      </div>
      <SendBackModal key={String(sendBack)} open={sendBack} busy={decide.isPending} onClose={() => setSendBack(false)}
        onSend={(note) => decide.mutate({ approve: false, note })} />
    </>
  );
}
