// Step 07: photo-AI consent, Clarity AI analysis, risks, safety rules, stylist edits and student approval.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ChevronDown, ChevronUp, ClipboardCheck, Copy, Info, KeyRound, Package, PenLine, Pencil, RefreshCw, ShieldAlert, ShieldCheck, Sparkles, Stethoscope, Utensils,
  Verified, X, Scissors, Leaf,
} from 'lucide-react';
import { ApiError, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usd } from '@/lib/format';
import { Banner, Card, Field, Modal, Pill, Spinner, Switch, useToast } from '@/components/ui';
import { consultApi, type AiStatus } from './data';
import {
  applyAiPlan, applyAiResults, applyApprovedResults, applyManual, applySupervision, clarityScore, colorPlanned, normalizeZones, testPieceOf, effectiveClientSummary, effectiveDietSuggestions,
  effectiveIssuesPresent, effectiveTreatmentSuggestions, effectiveWhatToDoToday, fieldLabel, hasPhoto, hasResults, hasUploadedImages, heatOnDamagedHair, isMen, manualFrom,
  criticalConflicts, markEdited, photosSharedWithAi, ruleConflicts, toCaseRecord, unconfirmedConflicts, unconfirmedMessage, uploadedImageCount,
  type Conflict, type ConflictResolution, type ConsultState, type ManualAnalysis, type Photo,
} from './model';
import { ManualAnalysisForm } from './ManualAnalysis';
import { ConflictConfirm, WetSetNote } from './Agreed';
import { productName, useProductLines } from './productLines';
import { jpegSrc, Label, NextBar, RiskItem, StepHead } from './parts';
import { buildDynamicPrompt, PART_KEYS } from './prompt';
import { plantPresets } from './plantBased';
import { PlantNote } from './PlantNote';
import type { StepProps } from './StepsIntake';

/** One analysis at a time per consultation (also stops React's dev double-run from calling the AI twice). */
const inFlight = new Set<string>();

/** What the waiting screen says while the first half of the analysis is written (changes every 3 seconds). */
const WAIT_STEPS = ['Reading the hair and photos…', 'Checking for risks…', "Building today's plan…"];

/** Keep only the keys one half of a split analysis is meant to answer. */
const pick = (json: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in json).map((k) => [k, json[k]]));

const scoreColor = (n: number) => (n >= 85 ? 'var(--ok)' : n >= 70 ? 'var(--warn)' : 'var(--danger)');

export function Step07({ s, set, next, back }: StepProps) {
  const toast = useToast();
  const { user } = useAuth();
  const latest = useRef(s);
  latest.current = s;
  const [directive, setDirective] = useState('');
  const [waitStep, setWaitStep] = useState(0);
  useEffect(() => {
    if (!s.isAiEvaluating) return undefined;
    setWaitStep(0);
    const id = window.setInterval(() => setWaitStep((n) => Math.min(n + 1, WAIT_STEPS.length - 1)), 3000);
    return () => window.clearInterval(id);
  }, [s.isAiEvaluating]);
  const [promptOpen, setPromptOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [consentAsk, setConsentAsk] = useState<((v: boolean | null) => void) | null>(null);
  const [edit, setEdit] = useState<null | 'issues' | 'today' | 'diet' | 'treat' | 'conclusion'>(null);
  const [photo, setPhoto] = useState<{ title: string; p: Photo } | null>(null);
  /** The hand-written analysis while it is being edited (null = form closed). */
  const [manual, setManual] = useState<ManualAnalysis | null>(null);
  /** The AI is switched off or has no key for this salon (GET /ai/status). */
  const [aiOff, setAiOff] = useState<AiStatus | null>(null);

  const productLines = useProductLines(s.salonId);
  const productSuggestions = productLines.map(productName).filter(Boolean);
  const student = s.performedByStudent;
  const canEdit = (x: ConsultState) => !(x.performedByStudent && (x.supervisionStatus === 'REQUESTED' || x.supervisionStatus === 'APPROVED')) && !x.isSignedAndLocked;
  const editable = canEdit(s);
  const openManual = () => setManual(manualFrom(latest.current));
  function saveManual() {
    if (!manual) return;
    const n = applyManual(latest.current, manual);
    latest.current = n;
    set(() => n);
    setManual(null);
    toast('Analysis saved.');
  }

  /** Checks whether the AI may be used for this salon. Returns false (and opens the form) when it is off. */
  async function aiAllowed(): Promise<boolean> {
    let status: AiStatus | null = null;
    try {
      status = await consultApi.aiStatus(latest.current.salonId);
    } catch {
      return true; // the evaluate call reports the problem
    }
    if (status && status.enabled === false) {
      setAiOff(status);
      const st = latest.current;
      if (canEdit(st) && !hasResults(st)) setManual((m) => m ?? manualFrom(st));
      return false;
    }
    setAiOff(null);
    return true;
  }

  const pendingConsent = useRef<((v: boolean | null) => void) | null>(null);
  function askConsent(): Promise<boolean | null> {
    return new Promise((resolve) => {
      pendingConsent.current = resolve;
      setConsentAsk(() => resolve);
    });
  }
  // Leaving the step while the question is open: stop waiting, nothing is analyzed or recorded.
  useEffect(() => () => pendingConsent.current?.(null), []);

  async function runAnalysis(custom?: string) {
    const key = latest.current.caseId;
    if (inFlight.has(key)) return;
    inFlight.add(key);
    try {
      await analyze(custom);
    } finally {
      inFlight.delete(key);
    }
  }

  async function analyze(custom?: string) {
    let st = latest.current;
    if (!canEdit(st)) return; // with (or approved by) the supervisor, or signed
    if (!(await aiAllowed())) {
      set((x) => ({ ...x, isAiEvaluating: false, isAiKeyMissing: false, aiError: null }));
      return;
    }
    st = latest.current;
    if (st.performedByStudent) {
      // Save the draft first: this counts toward the salon's daily student limit.
      try {
        await consultApi.save(toCaseRecord(st));
      } catch (e) {
        if (e instanceof ApiError && e.status > 0 && e.status < 500) {
          toast(e.message, true);
          return;
        }
      }
    }
    if (hasUploadedImages(st) && st.photoAiConsent == null) {
      const allowed = await askConsent();
      pendingConsent.current = null;
      setConsentAsk(null);
      if (allowed === null) return;
      st = { ...latest.current, photoAiConsent: allowed };
      set((x) => ({ ...x, photoAiConsent: allowed }));
    }
    // A hand-written analysis stays until the AI answers.
    set((x) => ({ ...x, isAiEvaluating: true, isAiKeyMissing: false, aiError: null }));
    try {
      const consent = photosSharedWithAi(st);
      const images = consent ? [st.inspirationImage, st.scalpImage, st.currentHairImage].filter(hasPhoto).map((p) => (p as Photo).base64) : [];
      // Two halves at the same time: risks, issues and the summary show as soon as they arrive, the plan follows.
      const ask = (part: 'core' | 'plan') => consultApi.evaluate({
        prompt: buildDynamicPrompt(st, custom ?? directive, productLines, part),
        images,
        photoConsent: consent,
        consultationId: st.caseId,
        salonId: st.salonId,
      }).then((d) => (d && typeof d === 'object' ? pick(d, PART_KEYS[part]) : null));
      const planAsk = ask('plan').catch(() => null);
      const core = await ask('core');
      if (!core) {
        set((x) => ({ ...x, isAiEvaluating: false, aiError: "The AI's answer couldn't be read. Try again or write the analysis yourself." }));
        return;
      }
      setManual(null);
      const consentNow = st.photoAiConsent;
      set((x) => ({ ...applyAiResults({ ...x, photoAiConsent: consentNow }, core), aiPlanPending: true, aiPlanFailed: false }));
      const plan = await planAsk;
      set((x) => (x.aiPlanPending ? applyAiPlan(x, core, plan) : x)); // not pending: re-run or replaced meanwhile
    } catch (e) {
      const msg = e instanceof ApiError && e.status > 0 ? e.message : `Connection failed: ${errorText(e)}`;
      set((x) => ({ ...x, isAiEvaluating: false, isAiKeyMissing: false, aiError: msg }));
    }
  }

  async function supervision(request: boolean) {
    setBusy(true);
    try {
      const st = latest.current;
      const result = request ? await consultApi.requestSupervision(toCaseRecord(st)) : await consultApi.supervision(st.caseId);
      let n = applySupervision(st, result);
      if (n.supervisionStatus === 'APPROVED') {
        n = applyApprovedResults(n, result.consultation as Record<string, unknown> | null);
        toast(`Approved by ${n.supervisorName ?? 'your supervisor'}. You can now go through the plan with the client.`);
      } else if (request) {
        toast('Sent for approval. Your supervisor can review and correct it.');
      }
      set(() => n);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  }

  // The mobile app analyzes as soon as this step opens; here only when there are no results yet
  // (and only when the AI is on for this salon; otherwise the form opens).
  useEffect(() => {
    const st = latest.current;
    if (!hasResults(st) && !st.aiError && !st.isSignedAndLocked && !st.isAiEvaluating && canEdit(st)) runAnalysis();
    else if (canEdit(st)) aiAllowed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Next / submit: a form still open is saved first, so nothing typed is lost and nothing blocks. */
  function proceed() {
    if (manual && editable) {
      const n = applyManual(latest.current, manual);
      latest.current = n;
      set(() => n);
      setManual(null);
    }
    const open = unconfirmedConflicts(latest.current);
    if (open.length) {
      toast(unconfirmedMessage(open), true);
      document.querySelector('.cs-confirm:not(.on), .cs-confirm [aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (submitForApproval) supervision(true);
    else next();
  }

  if (student && s.supervisionStatus === 'REQUESTED') {
    return (
      <div className="cs-step">
        <StepHead badge="Screen 07 • Feasibility & conflict engine" title="Waiting for your supervisor"
          sub='A licensed stylist or the salon manager is reviewing your finished consultation and may correct it. The client sees the plan once it is approved. Tap "Check again".' />
        <Card>
          <div className="row"><ClipboardCheck size={22} color="var(--info)" /><p className="bold">Sent for approval</p></div>
          <p className="small muted" style={{ marginTop: 6 }}>{s.serviceCategory} • {s.clientName || 'Walk-in Guest'}</p>
          <button className="btn btn-primary" style={{ marginTop: 14 }} disabled={busy} onClick={() => supervision(false)}>
            <RefreshCw size={16} /> {busy ? 'Checking…' : 'Check again'}
          </button>
        </Card>
        <NextBar onBack={back} onNext={() => supervision(false)} label={busy ? 'Checking…' : 'Check again'} busy={busy} />
      </div>
    );
  }

  const submitForApproval = student && s.supervisionStatus !== 'APPROVED';
  const score = clarityScore(s);
  const checklist = ruleConflicts(s);
  const source = s.analysisSource ?? (s.hasAiEvaluated ? 'AI' : null);
  const isAdmin = user?.activeRole === 'ROLE_ADMIN';
  const prompt = buildDynamicPrompt(s, directive, productLines);
  // Talking a conflict through with the client stays possible after approval; only signing ends it.
  const canConfirm = !s.isSignedAndLocked;
  const setResolutions = (list: ConflictResolution[]) => set((x) => ({ ...x, conflictResolutions: list }));
  const aiShown = hasResults(s) ? s.aiConflicts : [];
  const critical = criticalConflicts(s);
  const seen = new Set<string>(manual && editable ? manual.conflicts.map((c) => c.title.trim().toLowerCase()).filter(Boolean) : []);
  /** The confirm box goes under the first conflict with that title. */
  const confirmFor = (c: Conflict, key: number) => {
    const t = c.title.trim().toLowerCase();
    if (!t || seen.has(t)) return null;
    seen.add(t);
    return <ConflictConfirm c={c} idx={key} list={s.conflictResolutions} onChange={setResolutions} disabled={!canConfirm} />;
  };
  const open = unconfirmedConflicts(s);
  const wetSet = heatOnDamagedHair(s);
  const men = isMen(s);
  const count = uploadedImageCount(s);

  return (
    <div className="cs-step">
      <span className="cs-badge">Screen 07 • Feasibility & conflict engine</span>
      {student && s.supervisionStatus === 'REJECTED' && (
        <Banner tone="warn">
          <AlertTriangle size={18} />
          <span>Sent back by {s.supervisorName ?? 'your supervisor'}: {s.supervisionNote ?? '-'}<br />Make the changes (you can re-run the analysis), then submit again.</span>
        </Banner>
      )}
      {student && s.supervisionStatus === 'APPROVED' && (
        <Banner tone="ok">
          <Verified size={18} />
          <span>
            Approved by {s.supervisorName ?? 'your supervisor'}
            {s.supervisorEdited.length ? ` with corrections to: ${s.supervisorEdited.map(fieldLabel).join(', ')}` : ''}. These results are locked.
          </span>
        </Banner>
      )}
      <div>
        <h2 className="title">Feasibility & Safety Analysis</h2>
        <p className="cs-sub">Evaluates client chemical history, lifestyle habits, and tactile pull tests before chair service commences.</p>
      </div>

      {/* Intake & photos sent to AI */}
      <Card>
        <button type="button" className="row between" style={{ width: '100%', border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }}
          aria-expanded={reviewOpen} onClick={() => setReviewOpen(!reviewOpen)}>
          <div className="row" style={{ minWidth: 0 }}>
            <ClipboardCheck size={20} color="var(--bronze)" />
            <div style={{ minWidth: 0 }}>
              <p className="cs-label" style={{ margin: 0 }}>Intake & photos sent to AI <Pill tone="neutral">{count}/3 Photos</Pill></p>
              <p className="small muted">Review client intake data & uploaded images submitted for analysis</p>
            </div>
          </div>
          {reviewOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {reviewOpen && (
          <div className="stack" style={{ marginTop: 14 }}>
            <div className="row between"><p className="cs-label" style={{ margin: 0 }}>Attached diagnostic photos</p><span className="tiny muted">{hasUploadedImages(s) ? 'Tap photo to preview' : 'No photos attached'}</span></div>
            <div className="cs-thumbs">
              {([['1. Reference', s.inspirationImage], ['2. Scalp', s.scalpImage], ['3. Face / Hair', s.currentHairImage]] as [string, Photo | null][]).map(([t, p]) => (
                <button key={t} type="button" disabled={!p} aria-label={p ? `Preview ${t}` : `${t}: none`} onClick={() => p && setPhoto({ title: t, p })}>
                  {p ? <img src={jpegSrc(p.base64)} alt="" /> : <span>{t}<br />None</span>}
                </button>
              ))}
            </div>
            <ReviewGroup title="Client & service scope" items={[
              `Client: ${s.clientName || 'Walk-in Guest'}`, `Gender: ${s.clientGender}`, `Service: ${s.serviceCategory}`,
              `${usd(s.servicePrice)} • ${s.estimatedDurationMinutes} mins`, s.language ? `Lang: ${s.language}` : '',
            ]} />
            <ReviewGroup title={men ? 'Barber & cut specifications' : 'Aesthetic & vision goals'} items={men ? [
              s.menHairLength && `Length: ${s.menHairLength}`, s.fadeProfile && `Fade: ${s.fadeProfile}`, s.beardStyle && `Beard: ${s.beardStyle}`,
              s.hairlineRecession && `Hairline: ${s.hairlineRecession}`, s.groomingProduct && `Product: ${s.groomingProduct}`, s.grayPercentage > 0 ? `Gray: ${s.grayPercentage}%` : '',
            ] : [
              `Transformation: Lvl ${s.transformationLevel.toFixed(1)}/5`, s.selectedVibes.length ? `Vibes: ${s.selectedVibes.join(', ')}` : '',
              s.currentLoves.length ? `Loves: ${s.currentLoves.join(', ')}` : '', s.dealbreakers.length ? `Avoid: ${s.dealbreakers.join(', ')}` : '',
              `Ponytail Reach: ${s.frontMustReachPonytail ? 'Must Reach' : 'Flexible'}`,
            ]} />
            <ReviewGroup title="Lifestyle & wash habits" items={men ? [
              `Daily Style: ${s.stylingMinutes} mins`, s.menWashFrequency && `Wash: ${s.menWashFrequency}`, s.workoutSweatFrequency && `Sweat: ${s.workoutSweatFrequency}`,
              s.capHelmetUsage && `Cap/Helmet: ${s.capHelmetUsage}`,
            ] : [
              `Daily Style: ${s.stylingMinutes} mins`, s.womenWashFrequency && `Wash: ${s.womenWashFrequency}`, s.heatToolUsage && `Heat: ${s.heatToolUsage}`,
              s.ponytailFrequency && `Tie: ${s.ponytailFrequency}`,
            ]} />
            <ReviewGroup title="Physical strand & scalp findings" items={[
              `Elasticity: Lvl ${s.elasticityScore}/5 ${s.elasticityScore <= 2 ? '(Snaps)' : '(Rebounds)'}`, s.porosity && `Porosity: ${s.porosity}`,
              s.density && `Density: ${s.density}`, s.scalpHealth && `Scalp: ${s.scalpHealth}`, `Base: Level ${s.currentLevel}`,
              `Chemicals: ${s.chemicalHistory.length ? s.chemicalHistory.join('; ') : 'Virgin Hair'}`, s.stylistFormulaNotes && `Formula: ${s.stylistFormulaNotes}`,
            ]} />
            {colorPlanned(s) && (
              <ReviewGroup title="Color plan" items={[
                `Target: ${s.colorTargetLevel != null ? `Level ${s.colorTargetLevel}` : 'Not set'}`,
                ...normalizeZones(s.colorZones).map((z) => `Zone ${z.zone}: ${z.level != null ? `Level ${z.level}` : 'Level not set'}${z.pastColor ? ` • ${z.pastColor}` : ''}${z.condition ? ` • ${z.condition}` : ''}`),
                s.applicationOrder && `Order: ${s.applicationOrder}`,
                `Test piece: ${(() => { const tp = testPieceOf(s); return tp.result || (tp.skippedReason ? 'Skipped' : tp.required ? 'Needed' : 'Not needed'); })()}`,
              ]} />
            )}
          </div>
        )}
      </Card>

      {/* Dynamic prompt */}
      <Card>
        <button type="button" className="row between" style={{ width: '100%', border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }}
          aria-expanded={promptOpen} onClick={() => setPromptOpen(!promptOpen)}>
          <div className="row" style={{ minWidth: 0 }}>
            <Sparkles size={20} color="var(--bronze)" />
            <div style={{ minWidth: 0 }}>
              <p className="cs-label" style={{ margin: 0 }}>Dynamic AI engine prompt <Pill tone="neutral">{men ? 'Barber' : 'Atelier'}</Pill></p>
              <p className="small muted">Live synthesized intake, hair elasticity & chemical goals</p>
            </div>
          </div>
          {promptOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {promptOpen && (
          <div className="stack" style={{ marginTop: 14 }}>
            <div className="cs-tags">
              <span className="cs-tag">{s.clientName || 'Walk-in'}</span>
              <span className="cs-tag">{s.serviceCategory || 'All Services'}</span>
              <span className="cs-tag">Elasticity: Lvl {s.elasticityScore}/5</span>
              {s.porosity && <span className="cs-tag">{s.porosity}</span>}
              <span className="cs-tag">{hasPhoto(s.inspirationImage) || hasPhoto(s.currentHairImage) ? 'Photos Attached' : 'Text Only'}</span>
            </div>
            <div className="row between">
              <p className="cs-label" style={{ margin: 0 }}>Prompt sent to AI engine</p>
              <button className="btn btn-text btn-sm" onClick={() => navigator.clipboard?.writeText(prompt).then(() => toast('AI Prompt copied to clipboard!'), () => toast("Couldn't copy the prompt.", true))}>
                <Copy size={14} /> Copy
              </button>
            </div>
            <pre className="cs-prompt">{prompt}</pre>
            {editable && (
              <>
                <Field label="Custom stylist directive (optional)" htmlFor="dir" hint="Inject chemistry notes or specific styling requirements directly into the prompt:">
                  <textarea id="dir" className="textarea" rows={2} value={directive} onChange={(e) => setDirective(e.target.value)}
                    placeholder="e.g., Sensitive scalp, avoid direct scalp lightener. Focus on cool blonde tone..." />
                </Field>
                <div className="row wrap">
                  <button className="btn btn-primary btn-sm" disabled={s.isAiEvaluating || !!aiOff} onClick={() => runAnalysis(directive)}><Sparkles size={14} /> Re-run AI with Directives</button>
                  {directive && <button className="btn btn-text btn-sm" disabled={!!aiOff} onClick={() => { setDirective(''); runAnalysis(''); }}>Reset to Default</button>}
                </div>
              </>
            )}
          </div>
        )}
      </Card>

      {/* AI switched off for this salon (or no key): staff write the analysis */}
      {aiOff && (
        <Banner tone="info">
          <Info size={18} aria-hidden="true" />
          <div className="grow">
            <p className="bold">Write the analysis yourself</p>
            <p className="small">{aiOff.message || 'The AI analysis is off for this salon.'}</p>
            {isAdmin && <Link className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} to="/app/ai"><KeyRound size={14} /> Open AI settings</Link>}
          </div>
        </Banner>
      )}

      {/* AI state */}
      {s.isAiEvaluating ? (
        <Card>
          <Spinner />
          <p className="bold" style={{ textAlign: 'center' }} aria-live="polite">{WAIT_STEPS[waitStep]}</p>
          <p className="small muted" style={{ textAlign: 'center' }}>Risks and today's plan show first; the diet and home-care plan follows.</p>
        </Card>
      ) : manual && editable ? (
        <ManualAnalysisForm value={manual} onChange={setManual} onSave={saveManual} editingAi={s.hasAiEvaluated}
          onCancel={() => setManual(null)} productSuggestions={productSuggestions}
          resolutions={s.conflictResolutions} onResolutions={setResolutions} />
      ) : (
        <>
          {s.aiError && !aiOff && (
            <Banner tone="danger">
              <AlertTriangle size={18} />
              <div className="grow">
                <p className="bold">The AI couldn't finish the analysis</p>
                <p className="small">{s.aiError}</p>
                {editable && (
                  <div className="row wrap" style={{ marginTop: 8 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => runAnalysis()}><RefreshCw size={14} /> Try again</button>
                    <button className="btn btn-primary btn-sm" onClick={openManual}><PenLine size={14} /> Write it myself</button>
                  </div>
                )}
              </div>
            </Banner>
          )}
          {hasResults(s) ? (
            <>
              {critical.length > 0 && (
                <Banner tone="danger">
                  <ShieldAlert size={18} aria-hidden="true" />
                  <div className="grow" id="risky-banner">
                    <p className="bold">Risky: the safer plan comes first</p>
                    {critical.map((c, i) => (
                      <p key={i} className="small" style={{ marginTop: 4 }}><b>{c.title}:</b> {c.action}</p>
                    ))}
                  </div>
                </Banner>
              )}
              {s.aiPlanFailed && (
                <Banner tone="warn">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div className="grow">
                    <p className="bold">The diet and home-care plan couldn't be finished.</p>
                    {editable && <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => runAnalysis()}><RefreshCw size={14} /> Try again</button>}
                  </div>
                </Banner>
              )}
              <Card>
                <div className="row wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="row" style={{ minWidth: 0 }}>
                    <div className="cs-ring" style={{ ['--v' as string]: score, ['--c' as string]: scoreColor(score) } as React.CSSProperties} role="img" aria-label={`Clarity score ${score} percent`}>
                      <span>{score}%</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      {source === 'MANUAL' ? <Pill tone="neutral"><PenLine size={13} /> Written by staff</Pill>
                        : source === 'AI_EDITED' ? <Pill tone="info"><Pencil size={13} /> AI, edited by staff</Pill>
                          : <Pill tone="info"><ShieldCheck size={13} /> AI verified</Pill>}
                      <p className="bold" style={{ fontSize: 17, marginTop: 6 }}>
                        {score >= 85 ? 'High Alignment & Feasibility' : score >= 70 ? 'Moderate Compromise Needed' : 'Critical Chemistry Conflict'}
                      </p>
                      <p className="small muted">
                        {s.aiConflicts.length === 0 ? 'No chemical or structural risks noted.' : `${s.aiConflicts.length} risk${s.aiConflicts.length > 1 ? 's' : ''} noted.`}
                      </p>
                    </div>
                  </div>
                  {editable && <button className="btn btn-ghost btn-sm" onClick={openManual}><PenLine size={15} /> Edit analysis</button>}
                </div>
              </Card>
              {hasUploadedImages(s) && s.aiImageAnalysisSummary && (
                <Card>
                  <Label>AI multimodal photo observations ({count} photo{count > 1 ? 's' : ''})</Label>
                  <p className="small">{s.aiImageAnalysisSummary}</p>
                </Card>
              )}
              <ListCard icon={<Stethoscope size={18} />} title="Issues present & diagnosed risks" sub="Identified via photo evaluation and trichology intake"
                tag={s.isIssuesEditedByStylist || source === 'MANUAL' ? 'STYLIST EDITED' : 'AI DIAGNOSIS'} items={effectiveIssuesPresent(s)} onEdit={editable ? () => setEdit('issues') : undefined} editLabel="Edit Issues Present (Stylist Authority)" />
              <Card>
                <CardHead icon={<Scissors size={18} />} title="What you do today (in-chair protocol)" sub="Agreed formulation & execution protocol for this session"
                  tag={s.isWhatToDoEditedByStylist || source === 'MANUAL' ? 'STYLIST PLAN' : 'CHAIR ACTION'} onEdit={editable ? () => setEdit('today') : undefined} editLabel="Edit Today's In-Chair Action Plan" />
                <p className="small" style={{ marginTop: 8 }}>{effectiveWhatToDoToday(s) || '—'}</p>
              </Card>
              <Card>
                <CardHead icon={<Package size={18} />} title="Formula, products & upkeep" sub="Shown to the client on the shared summary"
                  tag={source === 'MANUAL' ? 'STYLIST' : 'PLAN'} onEdit={editable ? openManual : undefined} editLabel="Edit formula, products and maintenance" />
                {s.aiPlanPending ? <PlanPending /> : (
                  <dl className="cs-kv" style={{ marginTop: 10 }}>
                    <dt>Formula</dt><dd>{s.agreedFormula || '—'}</dd>
                    <dt>Products</dt><dd>{s.prescribedProducts.length ? s.prescribedProducts.join(', ') : '—'}</dd>
                    <dt>Maintenance</dt><dd>{s.maintenanceCycle || '—'}</dd>
                  </dl>
                )}
              </Card>
              {s.aiPlanPending ? (
                <Card><CardHead icon={<Utensils size={18} />} title="Food & nutrition suggestions" sub="Plant-based nutrition & vitamins to reinforce follicle health" tag="PLANT-BASED 🌱" editLabel="" /><PlanPending /></Card>
              ) : <ListCard icon={<Utensils size={18} />} title="Food & nutrition suggestions" sub="Plant-based nutrition & vitamins to reinforce follicle health"
                tag={s.isDietEditedByStylist || source === 'MANUAL' ? 'STYLIST EDITED' : 'PLANT-BASED 🌱'} items={effectiveDietSuggestions(s)} onEdit={editable ? () => setEdit('diet') : undefined} editLabel="Edit Food & Diet Suggestions" />}
              {s.aiPlanPending ? (
                <Card><CardHead icon={<Leaf size={18} />} title="Prescribed at-home treatments & care" sub="Prescribed clinical routine to sustain results between visits" tag="AT-HOME" editLabel="" /><PlanPending /></Card>
              ) : <ListCard icon={<Leaf size={18} />} title="Prescribed at-home treatments & care" sub="Prescribed clinical routine to sustain results between visits"
                tag={s.isTreatmentEditedByStylist || source === 'MANUAL' ? 'STYLIST PRESCRIBED' : 'AT-HOME'} items={effectiveTreatmentSuggestions(s)} onEdit={editable ? () => setEdit('treat') : undefined} editLabel="Edit Prescribed Treatments" />}
              {wetSet && <WetSetNote />}
              {aiShown.length > 0 && (
                <div className="stack">
                  <Label danger>{source === 'MANUAL' ? 'Risks noted by staff' : 'AI-detected conflicts'}</Label>
                  {aiShown.map((c, i) => (
                    <div key={i} className="stack" style={{ gap: 0 }}>
                      <RiskItem c={c} />
                      {confirmFor(c, i)}
                    </div>
                  ))}
                </div>
              )}
              <Card>
                <CardHead icon={s.stylistConclusion ? <Verified size={18} /> : <Sparkles size={18} />}
                  title={s.stylistConclusion ? 'Stylist clinical conclusion' : 'Executive consultation summary'}
                  sub={s.stylistConclusion ? 'Verified by Licensed Salon Professional' : 'Client-Friendly Alignment & Final Clarity Wrap-up'}
                  tag={s.stylistConclusion ? 'STYLIST' : 'SUMMARY'} onEdit={editable ? () => setEdit('conclusion') : undefined} editLabel="Edit / Provide Custom Stylist Conclusion" />
                <p className="small" style={{ marginTop: 8 }}>{effectiveClientSummary(s)}</p>
              </Card>
            </>
          ) : (
            <Card>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <p className="cs-label" style={{ margin: 0 }}>No analysis yet</p>
                  <p className="small muted">
                    {aiOff ? 'Write the analysis so the client gets a full plan.' : 'You can write the analysis yourself at any time.'}
                  </p>
                </div>
                <Pill tone="warn">MANUAL</Pill>
              </div>
              {editable && (
                <div className="row wrap" style={{ marginTop: 12 }}>
                  <button className="btn btn-primary btn-sm" onClick={openManual}><PenLine size={14} /> Write it myself</button>
                  {!aiOff && !s.aiError && <button className="btn btn-ghost btn-sm" onClick={() => runAnalysis()}><Sparkles size={14} /> Run the AI</button>}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* Clinical rules */}
      <div className="stack">
        <div>
          <Label>Physical diagnostic checklist (clinical rules)</Label>
          <p className="small muted">Automated salon safety rules derived from physical pull elasticity and chemical history:</p>
        </div>
        {!hasResults(s) && wetSet && <WetSetNote />}
        {checklist.length === 0 ? (
          <div className="cs-risk ok small">No physical or chemical contraindications detected in entered diagnostic profile.</div>
        ) : checklist.map((c, i) => (
          <div key={i} className="stack" style={{ gap: 0 }}>
            <RiskItem c={c} showGuideline />
            {confirmFor(c, 100 + i)}
          </div>
        ))}
      </div>

      {open.length > 0 && (
        <Banner tone="warn">
          <AlertTriangle size={18} aria-hidden="true" />
          <span>{unconfirmedMessage(open)}</span>
        </Banner>
      )}

      <Card>
        <div className="row between">
          <p className="bold">Professional Stylist Override</p>
          <Switch label="Professional stylist override" checked={s.isOverriddenByStylist} disabled={!editable} onChange={(v) => set((x) => ({ ...x, isOverriddenByStylist: v }))} />
        </div>
        {s.isOverriddenByStylist && (
          <Field label="Document your clinical justification for proceeding with high developer or custom technique:" htmlFor="ovr">
            <textarea id="ovr" className="textarea" rows={2} value={s.stylistOverrideReason} disabled={!editable}
              onChange={(e) => set((x) => ({ ...x, stylistOverrideReason: e.target.value }))} placeholder="e.g., Client passed 15-minute strand foil test with Olaplex No. 1." />
          </Field>
        )}
      </Card>

      <NextBar onBack={back}
        onNext={proceed}
        busy={busy || s.isAiEvaluating || s.aiPlanPending}
        label={submitForApproval ? (busy ? 'Sending…' : 'Submit for approval') : 'Next: Agreed Shared Summary'} />

      {/* Photo consent */}
      <Modal open={!!consentAsk} onClose={() => consentAsk?.(false)} title="Use photos in the AI analysis?" actions={
        <>
          <button className="btn btn-ghost" onClick={() => consentAsk?.(false)}>Analyze without photos</button>
          <button className="btn btn-primary" onClick={() => consentAsk?.(true)}>Client agrees</button>
        </>
      }>
        <div className="small muted stack" style={{ gap: 8 }}>
          <p>Ask the client: may we send the {count} photo(s) they shared to our AI provider (Google Gemini or OpenAI) to describe hair and scalp condition?</p>
          <ul className="cs-bullets">
            <li>Photos are used only for this consultation analysis.</li>
            <li>VELA MUSE does not use photos for face recognition or face measurements.</li>
            <li>Without consent, the analysis uses only the answers and the stylist's assessment.</li>
          </ul>
        </div>
      </Modal>

      <Modal open={!!photo} onClose={() => setPhoto(null)} title={photo ? `${photo.title} • Sent to AI` : ''} wide actions={<button className="btn btn-ghost" onClick={() => setPhoto(null)}>Close</button>}>
        {photo && <img className="cs-big-photo" src={jpegSrc(photo.p.base64)} alt={photo.title} />}
      </Modal>

      {edit === 'issues' && (
        <ListEditor title="Edit Client Hair & Scalp Issues" sub="Stylist decides the clinical diagnostic findings" currentLabel="Current diagnosed issues (tap ✕ to remove)"
          emptyText="No issues selected. Add custom issues below or pick from presets." placeholder="Add specific client issue..." saveLabel="Save Stylist Diagnosed Issues"
          initial={effectiveIssuesPresent(s)}
          presets={men ? ['Hairline recession & crown density depletion', 'Scalp sebum buildup & workout sweat irritation', 'Cuticle porosity from hot water & friction', 'Beard boundary coarseness & ingrown susceptibility']
            : ['Porosity elevation & cuticle weathering from heat tools', 'Tensile elasticity depletion from mechanical tension', 'Chemical fragility & moisture imbalance at mids/ends', 'Scalp barrier tightness & follicle dryness']}
          onClose={() => setEdit(null)}
          onSave={(list) => { set((x) => markEdited({ ...x, aiIssuesPresent: list, isIssuesEditedByStylist: true })); toast('Diagnosed issues updated by stylist!'); }} />
      )}
      {edit === 'diet' && (
        <ListEditor title="Edit Food & Nutrition Advice" sub="Tailor plant-based follicle nutrition advice for the guest" currentLabel="Current nutrition suggestions (tap ✕ to remove)"
          emptyText="No nutrition tips selected. Add custom items or choose presets below." placeholder="Add nutrition recommendation..." saveLabel="Save Stylist Nutrition Plan"
          initial={effectiveDietSuggestions(s)}
          presets={plantPresets(men)}
          footer={(list) => <PlantNote items={list} />}
          onClose={() => setEdit(null)}
          onSave={(list) => { set((x) => markEdited({ ...x, aiDietSuggestions: list, isDietEditedByStylist: true })); toast('Food & nutrition plan updated by stylist!'); }} />
      )}
      {edit === 'treat' && (
        <ListEditor title="Edit Prescribed Treatments & Routine" sub="Prescribe clinical at-home care routine for the guest" currentLabel="Prescribed care routine (tap ✕ to remove)"
          emptyText="No treatments prescribed. Add custom items or choose presets below." placeholder="Add prescribed at-home treatment..." saveLabel="Save Stylist Prescribed Treatments"
          initial={effectiveTreatmentSuggestions(s)}
          presets={men ? ['Clarifying tea tree scalp wash 2x/week to clear sweat & cap friction buildup', 'Topical rosemary & caffeine scalp serum before bed to energize root circulation', 'Water-soluble lightweight styling clay to prevent pore clogging along hairline', 'Leave-in cooling scalp tonic after training sessions to rebalance microflora']
            : ['Acidic bonding repair mask (pH 4.5–5.5) weekly for 10 minutes to seal cuticle', 'Thermal defense spray (up to 450°F) before any blow-dry or iron styling', 'Scalp hydrating balancing serum 2-3x weekly on clean, towel-dried roots', 'Silk or satin pillowcase to minimize mechanical friction and split ends']}
          onClose={() => setEdit(null)}
          onSave={(list) => { set((x) => markEdited({ ...x, aiTreatmentSuggestions: list, isTreatmentEditedByStylist: true })); toast('Prescribed treatments updated by stylist!'); }} />
      )}
      {edit === 'today' && (
        <TextEditor title="Edit Chair Execution Plan" sub="Specify the exact service steps you will perform today" presetsLabel="Quick preset protocols (tap to insert)"
          label="Stylist In-Chair Procedure Plan" placeholder="Enter the detailed in-chair plan for this guest..." saveLabel="Save Stylist Chair Plan"
          initial={effectiveWhatToDoToday(s)}
          presets={men ? ['Tailored perimeter taper fade with precision crown weight balancing, followed by clarifying scalp stimulation wash and matte clay styling.', 'Textured scissor crop removing excess bulk, neckline contouring, beard edge alignment, and soothing tea-tree scalp rinse.', 'Low-maintenance scissor silhouette with density retention around receding temples, paired with follicle energizing serum application.']
            : ['Execute customized dimensional lightening using bonded plex safeguard, tone with neutralizing gloss, and apply deep cortex moisture infusion.', 'Face-framing layered cut preserving ponytail reach, clearing split ends, followed by an acidic cuticle-sealing gloss treatment.', 'Keratin smoothing infusion with anti-frizz barrier defense, thermal blow-dry calibration, and strand elasticity reinforcement.']}
          onClose={() => setEdit(null)}
          onSave={(t) => { set((x) => markEdited({ ...x, aiWhatToDoToday: t, isWhatToDoEditedByStylist: true })); toast('In-chair execution plan updated by stylist!'); }} />
      )}
      {edit === 'conclusion' && (
        <TextEditor title="Stylist Consultation Conclusion" sub="Provide or refine your professional verdict for the guest" presetsLabel="Quick preset suggestions (tap to insert)"
          label="Stylist Clinical Conclusion & Plan" placeholder="Enter your clinical recommendations and expected outcome..." saveLabel="Save Stylist Conclusion"
          initial={s.stylistConclusion || effectiveClientSummary(s)}
          presets={men ? ['Precision cut tailored to density, hairline reinforcement, and clarifying scalp refresh.', 'Taper fade calibrated to head shape, matte clay finish, and sweat-defense wash routine.', 'Clean beard contour with balanced crown density and daily follicle nourishment.']
            : ['Dimensional lightening with bond-preservation plex safeguard and customized toner.', 'Restorative haircut with face-framing layers clearing ponytail reach, plus moisture mask.', 'Hydrating blowout defense with thermal protectant and targeted scalp barrier therapy.']}
          onClose={() => setEdit(null)}
          onSave={(t) => { set((x) => markEdited({ ...x, stylistConclusion: t.trim() })); toast('Stylist Conclusion saved and locked to consultation!'); }} />
      )}
    </div>
  );
}

function ReviewGroup({ title, items }: { title: string; items: (string | false)[] }) {
  const list = items.filter((x): x is string => !!x);
  return (
    <div>
      <p className="cs-label">{title}</p>
      <div className="cs-tags">{list.map((t) => <span key={t} className="cs-tag">{t}</span>)}</div>
    </div>
  );
}

/** A plan section while the second half of the analysis is still being written. */
function PlanPending() {
  return (
    <p className="small muted row" style={{ gap: 8, marginTop: 10 }} aria-live="polite">
      <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2, flex: "none" }} aria-hidden="true" /> Writing the diet and home-care plan…
    </p>
  );
}

function CardHead({ icon, title, sub, tag, onEdit, editLabel }: { icon: React.ReactNode; title: string; sub: string; tag: string; onEdit?: () => void; editLabel: string }) {
  return (
    <div className="row between" style={{ alignItems: 'flex-start' }}>
      <div className="row" style={{ minWidth: 0, alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--bronze)', marginTop: 2 }}>{icon}</span>
        <div style={{ minWidth: 0 }}>
          <p className="cs-label" style={{ margin: 0 }}>{title}</p>
          <p className="tiny muted">{sub}</p>
        </div>
      </div>
      <div className="row" style={{ flex: '0 0 auto', gap: 6 }}>
        <Pill tone="neutral">{tag}</Pill>
        {onEdit && <button className="icon-btn" aria-label={editLabel} onClick={onEdit}><Pencil size={16} /></button>}
      </div>
    </div>
  );
}

function ListCard(props: { icon: React.ReactNode; title: string; sub: string; tag: string; items: string[]; onEdit?: () => void; editLabel: string }) {
  return (
    <Card>
      <CardHead {...props} />
      <ul className="cs-bullets small" style={{ marginTop: 10 }}>{props.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </Card>
  );
}

function ListEditor(p: {
  title: string; sub: string; currentLabel: string; emptyText: string; placeholder: string; saveLabel: string;
  initial: string[]; presets: string[]; onClose: () => void; onSave: (list: string[]) => void;
  /** Extra content under the list (e.g. the plant-based reminder). */
  footer?: (list: string[]) => ReactNode;
}) {
  const [list, setList] = useState<string[]>(p.initial);
  const [add, setAdd] = useState('');
  const push = () => {
    const v = add.trim();
    if (!v) return;
    setList((l) => [...l, v]);
    setAdd('');
  };
  return (
    <Modal open onClose={p.onClose} title={p.title} wide actions={
      <>
        <button className="btn btn-ghost" onClick={p.onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={() => { p.onSave(list); p.onClose(); }}>{p.saveLabel}</button>
      </>
    }>
      <p className="small muted">{p.sub}</p>
      <p className="cs-label" style={{ marginTop: 12 }}>{p.currentLabel}</p>
      {list.length === 0 ? <p className="small muted">{p.emptyText}</p> : (
        <div className="stack" style={{ gap: 6 }}>
          {list.map((x, i) => (
            <div key={i} className="card warm tight row between">
              <span className="small" style={{ minWidth: 0 }}>{x}</span>
              <button className="icon-btn" aria-label={`Remove ${x}`} onClick={() => setList((l) => l.filter((_, j) => j !== i))}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <input className="input grow" aria-label={p.placeholder} placeholder={p.placeholder} value={add} onChange={(e) => setAdd(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); push(); } }} />
        <button className="btn btn-ghost btn-sm" onClick={push}>Add</button>
      </div>
      {p.footer?.(add.trim() ? [...list, add] : list)}
      <p className="cs-label" style={{ marginTop: 14 }}>Quick presets (tap to add)</p>
      <div className="chips">
        {p.presets.map((x) => (
          <button key={x} type="button" className="chip" aria-pressed={list.includes(x)} style={{ height: 'auto', padding: '8px 12px', textAlign: 'left' }}
            onClick={() => setList((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]))}>{x}</button>
        ))}
      </div>
    </Modal>
  );
}

function TextEditor(p: {
  title: string; sub: string; presetsLabel: string; label: string; placeholder: string; saveLabel: string;
  initial: string; presets: string[]; onClose: () => void; onSave: (t: string) => void;
}) {
  const [text, setText] = useState(p.initial);
  return (
    <Modal open onClose={p.onClose} title={p.title} wide actions={
      <>
        <button className="btn btn-ghost" onClick={p.onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!text.trim()} onClick={() => { p.onSave(text.trim()); p.onClose(); }}>{p.saveLabel}</button>
      </>
    }>
      <p className="small muted">{p.sub}</p>
      <p className="cs-label" style={{ marginTop: 12 }}>{p.presetsLabel}</p>
      <div className="stack" style={{ gap: 6 }}>
        {p.presets.map((x) => (
          <button key={x} type="button" className="cs-option small" onClick={() => setText(x)}>{x}</button>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <Field label={p.label} htmlFor="te">
          <textarea id="te" className="textarea" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={p.placeholder} />
        </Field>
      </div>
    </Modal>
  );
}
