// Supervisor reviews a student's consultation (StudentReviewScreen): correct the results, then approve or send back.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, EyeOff, Trash2 } from 'lucide-react';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, usd } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { consultApi } from './data';
import {
  BUCKET_KEYS, BUCKET_TITLES, emptyMenCut, emptyTexture, hasMenCut, hasTexture, outcomeLabel, readColorPlan, readMenCut, readResolutions, readTexture,
  resolutionComplete, sourceLabel, testPieceText, type Buckets, type CaseRecord, type ColorZone, type Conflict, type ConflictResolution, type MenCutDetails,
  type Supervision, type TextureProfile,
} from './model';
import { ConflictsField, ListField } from './ManualAnalysis';
import { ConflictConfirm } from './Agreed';
import { useConsultOptions, withChosen, type OptionKey } from './options';
import { productName, useProductLines } from './productLines';
import { SendBackModal } from './Supervision';
import './consult.css';
import { PlantNote } from './PlantNote';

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
  const origResolutions = readResolutions(c.conflictResolutions);
  const [resolutions, setResolutions] = useState<ConflictResolution[]>(() => origResolutions.map((r) => ({ ...r })));
  const origTexture = readTexture(c.textureProfile);
  const [texture, setTexture] = useState<TextureProfile>(() => origTexture ?? emptyTexture());
  const origCut = readMenCut(c.menCutDetails);
  const showCut = c.clientGender === 'Men' || !!origCut;
  const [cut, setCut] = useState<MenCutDetails>(() => origCut ?? emptyMenCut());
  const salonLines = useProductLines(c.salonId ?? null);
  const productSuggestions = salonLines.map(productName).filter(Boolean);
  const formulaSuggestions = salonLines.filter((l) => ['COLOR', 'LIGHTENER', 'DEVELOPER'].includes(l.category)).map(productName).filter(Boolean);
  const origColor = readColorPlan(c);
  const [target, setTarget] = useState<number | null>(origColor?.targetLevel ?? null);
  const [order, setOrder] = useState(origColor?.applicationOrder ?? '');
  const [zones, setZones] = useState<ColorZone[]>(() => (origColor?.zones ?? []).map((z) => ({ ...z })));
  const putZone = (zone: number, patch: Partial<ColorZone>) => setZones((l) => l.map((z) => (z.zone === zone ? { ...z, ...patch } : z)));
  const titles = new Set(conflicts.map((x) => x.title.trim().toLowerCase()).filter(Boolean));
  const orphans = resolutions.filter((r) => !titles.has(r.title.trim().toLowerCase()));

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
    const cleanRes = resolutions.filter(resolutionComplete).map((r) => ({ ...r, agreed: r.agreed.trim() }));
    if (JSON.stringify(cleanRes) !== JSON.stringify(origResolutions)) out.conflictResolutions = cleanRes;
    if (JSON.stringify(texture) !== JSON.stringify(origTexture ?? emptyTexture()) && (hasTexture(texture) || origTexture)) out.textureProfile = texture;
    if (origColor) {
      const cleanZones = zones.map((z) => ({ ...z, name: z.name.trim(), formula: z.formula.trim() }));
      if (JSON.stringify(cleanZones) !== JSON.stringify(origColor.zones)) out.colorZones = cleanZones;
      if (target !== origColor.targetLevel) out.colorTargetLevel = target;
      if (order !== origColor.applicationOrder) out.applicationOrder = order;
    }
    if (showCut && JSON.stringify(cut) !== JSON.stringify(origCut ?? emptyMenCut()) && (hasMenCut(cut) || origCut)) out.menCutDetails = { ...cut, notes: cut.notes.trim() };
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
    const answers = ['id', 'notes', 'conflictResolutions', 'textureProfile', 'menCutDetails', 'colorZones', 'colorTargetLevel', 'applicationOrder'];
    const changed = Object.keys(e).some((k) => !answers.includes(k));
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

        <Section title="What we agreed with the client (you can edit)" count={resolutions.filter(resolutionComplete).length}>
          <Card>
            <div className="stack">
              <p className="small muted">How each risk was settled with the client. The client sees this on their record.</p>
              {conflicts.filter((x) => x.title.trim()).length === 0 && orphans.length === 0 && <p className="small muted">No risks to confirm.</p>}
              {conflicts.filter((x, i, all) => x.title.trim() && all.findIndex((y) => y.title.trim().toLowerCase() === x.title.trim().toLowerCase()) === i).map((x, i) => (
                <div key={`${x.title}-${i}`} className="stack" style={{ gap: 6 }}>
                  <p className="small bold">{x.title.trim()} <span className="muted">({x.severity})</span></p>
                  <ConflictConfirm c={{ ...x, title: x.title.trim() }} idx={700 + i} list={resolutions} onChange={setResolutions} />
                </div>
              ))}
              {orphans.map((r) => (
                <div key={r.title} className="card warm tight row between">
                  <div style={{ minWidth: 0 }}>
                    <p className="small bold">{r.title}</p>
                    <p className="tiny muted">{outcomeLabel(r.outcome)}{r.agreed ? ` • ${r.agreed}` : ''}</p>
                  </div>
                  <button type="button" className="icon-btn" aria-label={`Remove agreement for ${r.title}`} onClick={() => setResolutions((l) => l.filter((y) => y !== r))}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </Card>
        </Section>

        <Section title="Texture (you can edit)">
          <Card>
            <div className="grid-3">
              <OptionSelect id="rv-curl" label="Natural texture" listKey="texture.curlPattern" value={texture.curlPattern} onChange={(v) => setTexture((t) => ({ ...t, curlPattern: v }))} />
              <OptionSelect id="rv-dmg" label="Current damage" listKey="texture.damage" value={texture.damageLevel} onChange={(v) => setTexture((t) => ({ ...t, damageLevel: v }))} />
              <OptionSelect id="rv-heat" label="Heat use" listKey="texture.heatHistory" value={texture.heatHistory} onChange={(v) => setTexture((t) => ({ ...t, heatHistory: v }))} />
            </div>
          </Card>
        </Section>

        {origColor && (
          <Section title="Color plan (you can edit)">
            <Card>
              <div className="stack">
                <div className="grid-2">
                  <Field label="Target level" htmlFor="rv-target">
                    <select id="rv-target" className="select" value={target ?? ''} onChange={(e) => setTarget(e.target.value ? Number(e.target.value) : null)}>
                      <option value="">Not set</option>
                      {LEVELS.map((l) => <option key={l} value={l}>Level {l}</option>)}
                    </select>
                  </Field>
                  <OptionSelect id="rv-order" label="Application order" listKey="color.applicationOrder" value={order} onChange={setOrder} />
                </div>
                {zones.map((z) => (
                  <div key={z.zone} className="cs-zone">
                    <p className="bold">{z.name}</p>
                    <div className="grid-3">
                      <Field label="Current level" htmlFor={`rv-z${z.zone}-lvl`}>
                        <select id={`rv-z${z.zone}-lvl`} className="select" value={z.level ?? ''} onChange={(e) => putZone(z.zone, { level: e.target.value ? Number(e.target.value) : null })}>
                          <option value="">Not set</option>
                          {LEVELS.map((l) => <option key={l} value={l}>Level {l}</option>)}
                        </select>
                      </Field>
                      <OptionSelect id={`rv-z${z.zone}-cond`} label="Condition" listKey="color.condition" value={z.condition} onChange={(v) => putZone(z.zone, { condition: v })} />
                      <OptionSelect id={`rv-z${z.zone}-past`} label="Past color" listKey="color.pastColor" value={z.pastColor} onChange={(v) => putZone(z.zone, { pastColor: v })} />
                      <OptionSelect id={`rv-z${z.zone}-dev`} label="Developer" listKey="color.developer" value={z.developer} onChange={(v) => putZone(z.zone, { developer: v })} />
                      <Field label="Processing (min)" htmlFor={`rv-z${z.zone}-min`}>
                        <input id={`rv-z${z.zone}-min`} className="input" type="number" min={0} max={600} step={1} value={z.minutes ?? ''}
                          onChange={(e) => {
                            const v = e.target.value.trim();
                            const n = Number(v);
                            putZone(z.zone, { minutes: v === '' || !Number.isFinite(n) ? null : Math.min(600, Math.max(0, Math.round(n))) });
                          }} />
                      </Field>
                    </div>
                    <Field label="Formula" htmlFor={`rv-z${z.zone}-f`}>
                      <input id={`rv-z${z.zone}-f`} className="input" value={z.formula} list={formulaSuggestions.length ? 'rv-color-lines' : undefined} autoComplete="off"
                        onChange={(e) => putZone(z.zone, { formula: e.target.value })} />
                    </Field>
                  </div>
                ))}
                {formulaSuggestions.length > 0 && <datalist id="rv-color-lines">{formulaSuggestions.map((x) => <option key={x} value={x} />)}</datalist>}
                <p className="small muted">
                  <b>Test piece:</b> {testPieceText(origColor.testPiece).text}
                  {origColor.testPiece?.skippedReason ? ` Reason: ${origColor.testPiece.skippedReason}` : ''}
                  {origColor.testPiece?.reasons.length ? ` Why needed: ${origColor.testPiece.reasons.join('; ')}.` : ''} The student records the test piece.
                </p>
              </div>
            </Card>
          </Section>
        )}

        {showCut && (
          <Section title="Haircut details (you can edit)">
            <Card>
              <div className="stack">
                <div className="grid-3">
                  <OptionSelect id="rv-gs" label="Guard on the sides" listKey="men.guards" value={cut.guardSides} onChange={(v) => setCut((m) => ({ ...m, guardSides: v }))} />
                  <OptionSelect id="rv-gb" label="Guard on the back" listKey="men.guards" value={cut.guardBack} onChange={(v) => setCut((m) => ({ ...m, guardBack: v }))} />
                  <OptionSelect id="rv-gt" label="Guard on top" listKey="men.guards" value={cut.guardTop} onChange={(v) => setCut((m) => ({ ...m, guardTop: v }))} />
                  <OptionSelect id="rv-fh" label="Fade height" listKey="men.fadeHeight" value={cut.fadeHeight} onChange={(v) => setCut((m) => ({ ...m, fadeHeight: v }))} />
                  <OptionSelect id="rv-fs" label="Where the fade starts" listKey="men.fadeStart" value={cut.fadeStart} onChange={(v) => setCut((m) => ({ ...m, fadeStart: v }))} />
                  <OptionSelect id="rv-nl" label="Neckline" listKey="men.neckline" value={cut.neckline} onChange={(v) => setCut((m) => ({ ...m, neckline: v }))} />
                </div>
                <Field label="Length on top (inches)" htmlFor="rv-top">
                  <input id="rv-top" className="input" type="number" min={0} max={24} step={0.25} style={{ maxWidth: 160 }} value={cut.topLengthInches ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      const n = Number(v);
                      setCut((m) => ({ ...m, topLengthInches: v === '' || !Number.isFinite(n) ? null : Math.min(24, Math.max(0, n)) }));
                    }} />
                </Field>
                <Field label="Cut notes" htmlFor="rv-cutnotes">
                  <textarea id="rv-cutnotes" className="textarea" rows={2} value={cut.notes} onChange={(e) => setCut((m) => ({ ...m, notes: e.target.value }))} />
                </Field>
              </div>
            </Card>
          </Section>
        )}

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
              <ListField id="rv-products" label="Prescribed products" items={products} onChange={setProducts} addLabel="Add a product" suggestions={productSuggestions} />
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
              <PlantNote items={diet} />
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

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function OptionSelect({ id, label, listKey, value, onChange }: { id: string; label: string; listKey: OptionKey; value: string; onChange: (v: string) => void }) {
  const options = withChosen(useConsultOptions().labels(listKey), value);
  return (
    <Field label={label} htmlFor={id}>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not set</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </Field>
  );
}
