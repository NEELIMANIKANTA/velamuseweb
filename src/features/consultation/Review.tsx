// Supervisor reviews a student's consultation (StudentReviewScreen): correct the results, then approve or send back.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, EyeOff } from 'lucide-react';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, usd } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { consultApi } from './data';
import { BUCKET_KEYS, BUCKET_TITLES, sourceLabel, type Buckets, type CaseRecord, type Conflict, type Supervision } from './model';
import { ConflictsField, ListField } from './ManualAnalysis';
import { SendBackModal } from './Supervision';
import './consult.css';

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
  const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const origConflicts: Conflict[] = c.conflicts ?? [];
  const [conflicts, setConflicts] = useState<Conflict[]>(() => origConflicts.map((x) => ({ ...x })));
  const [products, setProducts] = useState<string[]>(() => strs(c.prescribedProducts));
  const [issues, setIssues] = useState<string[]>(() => strs(c.issuesPresent));
  const [today, setToday] = useState(c.whatToDoToday ?? '');
  const [treatments, setTreatments] = useState<string[]>(() => strs(c.treatmentSuggestions));
  const [diet, setDiet] = useState<string[]>(() => strs(c.foodAndDietSuggestions));
  const [maintenance, setMaintenance] = useState(c.maintenanceCycle ?? '');

  /** Only the fields the supervisor actually changed (the server keeps everything else). */
  function edited(): Record<string, unknown> {
    const orig = (v?: string | null) => (v ?? '').trim();
    const summary = Object.fromEntries(BUCKET_KEYS.map((k) => [k, buckets[k].trim()]));
    const summaryChanged = BUCKET_KEYS.some((k) => orig(origSummary[k]) !== summary[k]);
    const list = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);
    const sameList = (a: string[], b: unknown) => JSON.stringify(list(a)) === JSON.stringify(list(strs(b)));
    const cleanRisks = conflicts
      .map((x) => ({ title: x.title.trim(), severity: x.severity || 'Notice', desc: x.desc.trim(), action: x.action.trim() }))
      .filter((x) => x.title || x.desc || x.action)
      .map((x) => ({ ...x, title: x.title || 'Safety note' }));
    const out: Record<string, unknown> = {
      ...(JSON.stringify(cleanRisks) !== JSON.stringify(origConflicts) ? { conflicts: cleanRisks } : {}),
      ...(!sameList(products, c.prescribedProducts) ? { prescribedProducts: list(products) } : {}),
      ...(!sameList(issues, c.issuesPresent) ? { issuesPresent: list(issues) } : {}),
      ...(today.trim() !== orig(c.whatToDoToday) ? { whatToDoToday: today.trim() } : {}),
      ...(!sameList(treatments, c.treatmentSuggestions) ? { treatmentSuggestions: list(treatments) } : {}),
      ...(!sameList(diet, c.foodAndDietSuggestions) ? { foodAndDietSuggestions: list(diet) } : {}),
      ...(maintenance.trim() !== orig(c.maintenanceCycle) ? { maintenanceCycle: maintenance.trim() } : {}),
    };
    return {
      id: c.id,
      ...out,
      ...(formula.trim() !== orig(c.agreedFormula) ? { agreedFormula: formula.trim() } : {}),
      ...(conclusion.trim() !== origConclusion.trim() ? { stylistConclusion: conclusion.trim() } : {}),
      ...(notes.trim() !== orig(c.notes) ? { notes: notes.trim() } : {}),
      ...(clarity !== Math.round(c.clarityScore ?? 0) ? { clarityScore: clarity } : {}),
      ...(summaryChanged ? { summary: { ...origSummary, ...summary } } : {}),
    };
  }

  /** The approval payload: an AI result the supervisor changed becomes 'AI_EDITED'. */
  function approval(): Record<string, unknown> {
    const e = edited();
    const changed = Object.keys(e).some((k) => k !== 'id' && k !== 'notes');
    return changed && c.analysisSource === 'AI' ? { ...e, analysisSource: 'AI_EDITED' } : e;
  }

  const decide = useMutation({
    mutationFn: ({ approve, note }: { approve: boolean; note?: string }) => consultApi.decide(item.id, approve, note, approve ? approval() : undefined),
    onSuccess: (_, v) => {
      toast(v.approve ? 'Approved. The student can now go through the plan with the client.' : 'Sent back to the student.');
      qc.invalidateQueries({ queryKey: ['consult'] });
      nav('/app/consult');
    },
    onError: (e) => toast(errorText(e), true),
  });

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

        {c.analysisSource && (
          <p className="small muted">Analysis: <Pill tone={c.analysisSource === 'MANUAL' ? 'neutral' : 'info'}>{sourceLabel(c.analysisSource)}</Pill></p>
        )}

        <Section title="Risks found (you can edit)" count={conflicts.length}>
          <Card><ConflictsField id="rv-risks" items={conflicts} onChange={setConflicts} /></Card>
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
              <Field label="In-chair plan" htmlFor="rv-today">
                <textarea id="rv-today" className="textarea" rows={3} value={today} onChange={(e) => setToday(e.target.value)} />
              </Field>
              <ListField id="rv-products" label="Prescribed products" items={products} onChange={setProducts} addLabel="Add a product" />
              <Field label="Maintenance cycle" htmlFor="rv-maint">
                <input id="rv-maint" className="input" value={maintenance} onChange={(e) => setMaintenance(e.target.value)} />
              </Field>
            </div>
          </Card>
        </Section>

        <Section title="Findings and home care">
          <Card>
            <div className="stack">
              <ListField id="rv-issues" label="Issues present" items={issues} onChange={setIssues} addLabel="Add an issue" multiline />
              <ListField id="rv-treat" label="At-home treatments" items={treatments} onChange={setTreatments} addLabel="Add a treatment" multiline />
              <ListField id="rv-diet" label="Food and nutrition advice" items={diet} onChange={setDiet} addLabel="Add advice" multiline />
            </div>
          </Card>
        </Section>

        <Section title="Shared plan">
          <Card>
            <div className="stack">
              {BUCKET_KEYS.map((k) => (
                <Field key={k} label={BUCKET_TITLES[k]} htmlFor={`rv-${k}`}>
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
