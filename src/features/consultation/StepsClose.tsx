// Steps 08–10: shared summary, confidence check + e-signature, chair operations.
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Armchair, CalendarDays, Camera, CameraOff, CheckCircle2, Clock, FileText, Lock, Pause, Play, Scissors, Sparkles, Sun, Timer, TrendingUp, Verified,
} from 'lucide-react';
import { ApiError, errorText } from '@/lib/api';
import { Banner, Card, Field, Pill, Spinner, Stat, useToast } from '@/components/ui';
import { chairGrid, consultApi, CONSENT_VERSION, removeDraft } from './data';
import {
  afterSigningRecord, BUCKET_TITLES, criticalConflicts, riskTickMissing, chairSeconds, colorPlanOf, detectedConflicts, fallbackBuckets, displayClientName, effectiveClientSummary, effectiveDietSuggestions, effectiveIssuesPresent,
  effectiveTreatmentSuggestions, FOAM_DECLINED_STATEMENT, foamDeclined, hasMenCut, hasUploadedImages, heatOnDamagedHair, isMen, keptResolutions, localIso, parseLocal, parseServer,
  HAIR_INTEGRITY_MISSING, hairIntegrityMissing, photosSharedWithAi, rollerSetOf, stationSeconds, TEST_PIECE_MISSING, testPieceMissing, timerText, timerVerbose, toCaseRecord, type CaseRecord, type ChairStation, type ConsultState,
} from './model';
import { Label, NextBar, SignaturePad, Stars, StepHead, type SignaturePadHandle } from './parts';
import { AgreedCard, ColorPlanCard, MenCutCard, RollerSetCard, WetSetNote } from './Agreed';
import { BookNextModal } from './BookNext';
import { consentSuffix, starsText, trOf } from './i18n';
import type { StepProps } from './StepsIntake';

// ------------------------------------------------------------------ 08

export function Step08({ s, next, back }: StepProps) {
  const t = trOf(s);
  const sum = s.bucketSummary;
  const agreed = keptResolutions(s);
  const roller = rollerSetOf(s);
  const color = colorPlanOf(s);
  const men = isMen(s);
  const fb = fallbackBuckets(s);
  const buckets = [
    {
      num: '01', title: t(BUCKET_TITLES.serviceToday), icon: <Sparkles size={18} />,
      val: sum?.serviceToday || fb.serviceToday,
      sub: s.agreedFormula ? `${t('Formula: ')}${s.agreedFormula}` : s.stylistFormulaNotes ? `${t('Stylist Notes: ')}${s.stylistFormulaNotes}` : t('Formulation to be prepared at chair'),
    },
    {
      num: '02', title: t(BUCKET_TITLES.targetShape), icon: <Scissors size={18} />,
      val: sum?.targetShape || fb.targetShape,
      sub: t(men ? 'Barber taper & perimeter alignment' : s.frontMustReachPonytail ? 'Protects ponytail reach during styling' : 'Custom movement and texture framing'),
    },
    {
      num: '03', title: t(BUCKET_TITLES.maintenance), icon: <CalendarDays size={18} />,
      val: sum?.maintenance || fb.maintenance,
      sub: s.maintenanceCycle && s.maintenanceCycle !== (sum?.maintenance || fb.maintenance) ? `${t('Cycle: ')}${s.maintenanceCycle}` : t('Recommended salon cadence to preserve look'),
    },
    {
      num: '04', title: t(BUCKET_TITLES.atHomeRoutine), icon: <Sun size={18} />,
      val: sum?.atHomeRoutine || fb.atHomeRoutine,
      sub: t('Stylist-prescribed daily home regimen'),
    },
    {
      num: '05', title: t(BUCKET_TITLES.roadmap), icon: <TrendingUp size={18} />,
      val: sum?.roadmap || fb.roadmap,
      sub: t('Prioritizes strand integrity and chemical safety'),
    },
    {
      num: '06', title: t(BUCKET_TITLES.investment), icon: <Timer size={18} />,
      val: sum?.investment || fb.investment,
      sub: t('Transparent agreement agreed before service begins'),
    },
  ];
  const summary = effectiveClientSummary(s);
  return (
    <div className="cs-step">
      <StepHead badge={t('Screen 08 • Mutual agreement')} title={t('Shared Consultation Summary')}
        sub={t('The 6 clarity buckets mutually agreed across the chair before scissors or chemicals touch hair.')} />
      {heatOnDamagedHair(s) && <WetSetNote tr={t} />}
      {summary && (
        <Card className="warm">
          <div className="row between">
            <p className="cs-label" style={{ margin: 0 }}>
              {s.stylistConclusion ? <><Verified size={14} /> {t('Stylist clinical conclusion')}</> : <><Sparkles size={14} /> {t('Executive consultation summary')}</>}
            </p>
            <Pill tone={s.stylistConclusion ? 'ok' : 'info'}>{t(s.stylistConclusion ? 'STYLIST' : s.analysisSource === 'MANUAL' ? 'WRITTEN BY STAFF' : 'AI ALIGNED')}</Pill>
          </div>
          <p style={{ marginTop: 8, fontWeight: 600 }}>{summary}</p>
        </Card>
      )}
      <div className="grid-2">
        {buckets.map((b) => (
          <Card key={b.num}>
            <div className="cs-bucket">
              <span className="ic" aria-hidden="true">{b.icon}</span>
              <div style={{ minWidth: 0 }}>
                <p className="cs-label" style={{ margin: 0 }}>{b.num} • {b.title}</p>
                <p className="bold" style={{ marginTop: 4 }}>{b.val || '—'}</p>
                <p className="tiny muted" style={{ marginTop: 4 }}>{b.sub}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <AgreedCard items={agreed} tr={t} />
      {men && hasMenCut(s.menCutDetails) && <MenCutCard m={s.menCutDetails} tr={t} />}
      {color && <ColorPlanCard plan={color} tr={t} />}
      {roller && <RollerSetCard r={roller} tr={t} />}
      <Card>
        <Label>{t('Diagnosed issues identified')}</Label>
        <ul className="cs-bullets small">{effectiveIssuesPresent(s).map((x, i) => <li key={i}>{x}</li>)}</ul>
        <hr className="sep" />
        <Label>{t('Plant-based food & nutrition suggestions')}</Label>
        <ul className="cs-bullets small">{effectiveDietSuggestions(s).map((x, i) => <li key={i}>{x}</li>)}</ul>
        <hr className="sep" />
        <Label>{t('Prescribed at-home treatments & care protocol')}</Label>
        <ul className="cs-bullets small">{effectiveTreatmentSuggestions(s).map((x, i) => <li key={i}>{x}</li>)}</ul>
        {s.prescribedProducts.length > 0 && (
          <>
            <p className="cs-label" style={{ marginTop: 14 }}>{t('Prescribed salon products:')}</p>
            <div className="cs-tags">{s.prescribedProducts.map((x) => <span key={x} className="cs-tag">{x}</span>)}</div>
          </>
        )}
      </Card>
      <NextBar onBack={back} onNext={next} label={t('Next: Dual Confidence Sign-Off')} backLabel={t('Back')} />
    </div>
  );
}

// ------------------------------------------------------------------ 09

const PLAN_TEXT =
  'I have reviewed the 6 agreed consultation buckets, chemical history disclosures, and maintenance roadmap. Both parties consent to proceed.';
const ESIGN_TEXT =
  'I agree to use an electronic signature. It has the same legal effect as my handwritten signature. I can ask the salon for a paper or PDF copy of this signed consultation at any time.';

export function Step09({ s, set, next, back }: StepProps) {
  const toast = useToast();
  const qc = useQueryClient();
  const clientPad = useRef<SignaturePadHandle>(null);
  const stylistPad = useRef<SignaturePadHandle>(null);
  const [clientName, setClientName] = useState(s.clientSignerName || s.clientName);
  const [saving, setSaving] = useState(false);
  // A student (or a stylist whose work needs approval) confirms they went through the approved plan with the client.
  const [performerConfirmed, setPerformerConfirmed] = useState(false);
  const locked = s.isSignedAndLocked;
  const high = s.clientConfidence >= 4 && s.stylistConfidence >= 4;
  const t = trOf(s);
  const noFoam = foamDeclined(s);
  const risky = criticalConflicts(s).length > 0;
  const needsTestPiece = !locked && testPieceMissing(s);
  const needsIntegrity = !locked && hairIntegrityMissing(s);

  async function signAndLock() {
    const name = clientName.trim();
    if (testPieceMissing(s)) return toast(t(TEST_PIECE_MISSING), true);
    if (hairIntegrityMissing(s)) return toast(t(HAIR_INTEGRITY_MISSING), true);
    if (!s.termsAccepted) return toast('Please acknowledge the consultation terms & chemical plan first.', true);
    if (!s.esignConsentAccepted) return toast('The client must agree to sign electronically.', true);
    if (noFoam && !s.rollerClientAgreed) return toast('The client must tick that they continue without setting foam.', true);
    if (riskTickMissing(s)) return toast(t('The client must tick that they understand the risks and agree to the plan.'), true);
    if (s.performedByStudent && !performerConfirmed) return toast(t('Tick that you went through the approved plan with the client.'), true);
    if (!name) return toast("Enter the client's printed name.", true);
    if (clientPad.current?.isEmpty() !== false) return toast('The client needs to sign in the box.', true);
    if (stylistPad.current?.isEmpty() !== false) return toast('The stylist needs to sign in the box.', true);
    const clientPng = clientPad.current?.toPngBase64();
    const stylistPng = stylistPad.current?.toPngBase64();
    if (!clientPng || !stylistPng) return toast('Could not read a signature. Please sign again.', true);
    setSaving(true);
    try {
      const record = toCaseRecord({ ...s, clientSignerName: name });
      const result = await consultApi.sign(s.caseId, {
        consultation: record,
        clientSignerName: name,
        clientSignature: clientPng,
        stylistSignature: stylistPng,
        planConsent: s.termsAccepted,
        esignConsent: s.esignConsentAccepted,
        photoConsent: photosSharedWithAi(s),
        consentVersion: `${CONSENT_VERSION}${consentSuffix(s.language)}`,
        performerConfirmed: s.performedByStudent ? performerConfirmed : undefined,
      });
      const signedAt = parseServer(result?.signedAt ?? null)?.toISOString() ?? new Date().toISOString();
      set((x) => ({ ...x, clientSignerName: name, isSignedAndLocked: true, signedAt, signatureHash: result?.contentHash ?? null, signedRecord: record }));
      qc.invalidateQueries({ queryKey: ['consult'] });
      toast("Consultation signed and locked to the client's hair journey.");
      next();
    } catch (e) {
      const msg = e instanceof ApiError
        ? e.status === 403 ? (s.performedByStudent ? e.message : 'Only a licensed stylist or the salon manager can sign as the professional.')
          : e.status === 0 ? 'Signing needs an internet connection. Nothing was signed; please try again.' : e.message
        : errorText(e);
      toast(msg, true);
    } finally {
      setSaving(false);
    }
  }

  const stylistLabel = s.performedByStudent
    ? s.supervisorName ? `${t('Supervising stylist signature')} • ${s.supervisorName}` : t('Supervising stylist signature')
    : s.assignedStylist ? `${t('Stylist signature')} • ${s.assignedStylist}` : t('Stylist signature');

  return (
    <div className="cs-step">
      <StepHead badge={t('Screen 09 • Dual sign-off & legal lock')} title={t('Confidence Check')}
        sub={t('Both client and stylist confirm mutual alignment before scissors or chemicals touch hair.')} />
      <div className="grid-2">
        <Card>
          <Label>{t('Client confidence')}</Label>
          <p className="small muted" style={{ fontStyle: 'italic' }}>{t('“I feel heard and understand the expected result and at-home maintenance.”')}</p>
          <Stars label={t('Client confidence')} value={s.clientConfidence} disabled={locked} onChange={(v) => set((x) => ({ ...x, clientConfidence: v }))} />
          <p className="small bold">{starsText(s, s.clientConfidence)}</p>
        </Card>
        <Card>
          <Label>{t('Master stylist confidence')}</Label>
          <p className="small muted" style={{ fontStyle: 'italic' }}>{t('“I have tested strand integrity and can safely deliver the agreed formulation.”')}</p>
          <Stars label={t('Master stylist confidence')} value={s.stylistConfidence} disabled={locked} onChange={(v) => set((x) => ({ ...x, stylistConfidence: v }))} />
          <p className="small bold">{starsText(s, s.stylistConfidence)}</p>
        </Card>
      </div>
      {needsTestPiece && <Banner tone="danger"><span>{t(TEST_PIECE_MISSING)}</span></Banner>}
      {needsIntegrity && <Banner tone="danger"><span>{t(HAIR_INTEGRITY_MISSING)}</span></Banner>}
      {!high && <Banner tone="warn">{t('Rating is below 4/5. Please pause to clarify haircut length or chemistry expectations before signing.')}</Banner>}

      <Card>
        <div className="stack">
          <label className="check">
            <input type="checkbox" checked={s.termsAccepted} disabled={locked} onChange={(e) => set((x) => ({ ...x, termsAccepted: e.target.checked }))} />
            <span>
              <span className="bold">{t('Mutual Understanding & Consent')}</span>
              <span className="small muted" style={{ display: 'block' }}>{t(PLAN_TEXT)}</span>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={s.esignConsentAccepted} disabled={locked} onChange={(e) => set((x) => ({ ...x, esignConsentAccepted: e.target.checked }))} />
            <span>
              <span className="bold">{t('Consent to Sign Electronically')}</span>
              <span className="small muted" style={{ display: 'block' }}>{t(ESIGN_TEXT)}</span>
            </span>
          </label>
          {s.performedByStudent && !locked && (
            <label className="check" id="performer-tick">
              <input type="checkbox" checked={performerConfirmed} onChange={(e) => setPerformerConfirmed(e.target.checked)} />
              <span>
                <span className="bold">{t('I went through the approved plan with the client')}</span>
                <span className="small muted" style={{ display: 'block' }}>
                  {t('Approved by')} {s.supervisorName ?? t('your supervisor')}. {t('Your name is saved on the signed record with theirs and the client’s.')}
                </span>
              </span>
            </label>
          )}
          {risky && (
            <label className="check" id="risk-tick">
              <input type="checkbox" checked={s.riskClientAgreed} disabled={locked} required aria-required="true"
                onChange={(e) => set((x) => ({ ...x, riskClientAgreed: e.target.checked }))} />
              <span>
                <span className="bold">{t('Client understands the risks and agrees to the plan')}</span>
                <span className="small muted" style={{ display: 'block' }}>{t('The risks were explained to me, and I agree to the plan we chose for today.')}</span>
              </span>
            </label>
          )}
          {noFoam && (
            <label className="check">
              <input type="checkbox" checked={s.rollerClientAgreed} disabled={locked} required aria-required="true"
                onChange={(e) => set((x) => ({ ...x, rollerClientAgreed: e.target.checked }))} />
              <span>
                <span className="bold">{t('Client agrees to continue without setting foam')}</span>
                <span className="small muted" style={{ display: 'block' }}>“{t(FOAM_DECLINED_STATEMENT)}”</span>
              </span>
            </label>
          )}
          <div className="row small muted">
            {photosSharedWithAi(s) ? <Camera size={16} /> : <CameraOff size={16} />}
            <span>
              {t(!hasUploadedImages(s) ? 'No photos were taken for this consultation.'
                : photosSharedWithAi(s) ? 'Client agreed to share their photos with the AI analysis.' : "Client's photos were NOT shared with the AI.")}
            </span>
          </div>
        </div>
      </Card>

      {!locked ? (
        <>
          <Card>
            <div className="stack-lg">
              <Field label={t("Client's printed name")} htmlFor="signer">
                <input id="signer" className="input" autoComplete="off" value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </Field>
              <SignaturePad ref={clientPad} label={t('Client signature')} hintText={t('Sign here')} clearText={t('Clear')} />
              <SignaturePad ref={stylistPad} label={stylistLabel} hintText={t('Sign here')} clearText={t('Clear')} />
              <p className="tiny muted">{t('The signed plan is locked. Later corrections are added as dated amendments.')}</p>
            </div>
          </Card>
          <div className="cs-actions">
            <button type="button" className="btn btn-ghost" onClick={back}>{t('Back')}</button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={signAndLock}>
              <Lock size={18} /> {t(saving ? 'Signing…' : 'Sign & Lock Consultation')}
            </button>
          </div>
        </>
      ) : (
        <Card className="warm">
          <div className="row"><CheckCircle2 size={22} color="var(--ok)" /><p className="cs-label" style={{ margin: 0 }}>{t('Consultation locked & sealed')}</p></div>
          <p className="small" style={{ marginTop: 6 }}>
            {t('Signed')} {s.signedAt ? new Date(s.signedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''} • {t('Ready for Chair Station')}
          </p>
          {s.signatureHash && s.signatureHash.length >= 12 && <p className="tiny muted">Record fingerprint {s.signatureHash.substring(0, 12)}…</p>}
          <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={next}><Armchair size={18} /> {t('Go to Live Chair Station')}</button>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ 10

interface SalonNumbers { today: number; last30: number; signed: number; avgClarity: number | null; signedPct: number | null }

function salonNumbers(cases: CaseRecord[]): SalonNumbers {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const recent = cases.filter((c) => {
    if (!c.date) return false;
    const d = new Date(`${c.date}T00:00:00`);
    return !Number.isNaN(d.getTime()) && d >= start;
  });
  const scored = recent.filter((c) => (c.clarityScore ?? 0) > 0);
  const signed = recent.filter((c) => !!c.signedAt).length;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    today: cases.filter((c) => c.date === todayStr).length,
    last30: recent.length,
    signed,
    avgClarity: scored.length ? Math.round(scored.reduce((a, c) => a + (c.clarityScore ?? 0), 0) / scored.length) : null,
    signedPct: recent.length ? Math.round((signed * 100) / recent.length) : null,
  };
}

export function Step10({ s, set, back, onFinish }: StepProps & { onFinish: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bookNext, setBookNext] = useState(false);
  const stations = useQuery({ queryKey: ['consult', 'chairs', s.salonId], queryFn: () => chairGrid(s.salonId) });
  const cases = useQuery({ queryKey: ['consult', 'list', s.salonId], queryFn: () => consultApi.list(s.salonId) });
  const numbers = cases.data ? salonNumbers(cases.data) : cases.error ? salonNumbers([]) : null;
  const running = s.isChairActive;

  // Live timer
  useEffect(() => {
    if (!running || s.isChairPaused) return;
    const t = window.setInterval(() => tick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, [running, s.isChairPaused]);

  // Reopened from the hub or another device: pick up the chair this client is seated in.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || running || !stations.data) return;
    restored.current = true;
    const email = s.clientEmail.trim().toLowerCase();
    const st = stations.data.find((x) => x.isChairActive && (email ? x.clientEmail.toLowerCase() === email : x.clientName === s.clientName));
    if (st) {
      const start = parseLocal(st.startTime) ?? Date.now() - (st.minutesElapsed ?? 0) * 60000;
      set((x) => ({ ...x, isChairActive: true, isChairPaused: false, assignedChairNumber: st.chairNumber, chairStartTime: start }));
    } else {
      const free = stations.data.find((x) => !x.isChairActive);
      const current = stations.data.find((x) => x.chairNumber === s.assignedChairNumber);
      if (free && current?.isChairActive) set((x) => ({ ...x, assignedChairNumber: free.chairNumber }));
    }
  }, [stations.data, running, s.clientEmail, s.clientName, s.assignedChairNumber, set]);

  const secs = chairSeconds(s);
  const conflicts = detectedConflicts(s);
  const chosen = stations.data?.find((x) => x.chairNumber === s.assignedChairNumber);
  const chairTaken = !running && !!chosen?.isChairActive;

  async function start() {
    const now = Date.now();
    const station: ChairStation = {
      chairNumber: s.assignedChairNumber,
      stylistName: s.assignedStylist,
      stylistId: s.stylistId,
      clientName: s.clientName,
      clientEmail: s.clientEmail,
      service: s.serviceCategory,
      servicePrice: s.servicePrice,
      estimatedDurationMinutes: s.estimatedDurationMinutes,
      stage: 'On Chair • Active Service',
      alert: conflicts.length ? `⚠️ ${conflicts[0].title}` : 'Proceeding as planned',
      minutesElapsed: 0,
      hasConflict: conflicts.length > 0,
      isChairActive: true,
      startTime: localIso(now),
    };
    set((x) => ({ ...x, isChairActive: true, isChairPaused: false, chairStartTime: now, actualChairMinutesElapsed: 0, actualChairSecondsElapsed: 0 }));
    try {
      await consultApi.saveChair(station);
    } catch (e) {
      toast(`Chair board not updated: ${errorText(e)}`, true);
    }
    qc.invalidateQueries({ queryKey: ['consult', 'chairs'] });
  }

  function togglePause() {
    set((x) => {
      if (x.isChairPaused) return { ...x, isChairPaused: false, chairStartTime: Date.now() - x.actualChairSecondsElapsed * 1000 };
      const sec = chairSeconds(x);
      return { ...x, isChairPaused: true, actualChairSecondsElapsed: sec, actualChairMinutesElapsed: Math.floor(sec / 60) };
    });
  }

  async function complete() {
    setBusy(true);
    const now = Date.now();
    const sec = s.isChairPaused ? s.actualChairSecondsElapsed : s.chairStartTime != null ? Math.max(0, Math.floor((now - s.chairStartTime) / 1000)) : s.actualChairSecondsElapsed;
    const done: ConsultState = { ...s, isChairActive: false, isChairPaused: false, chairEndTime: now, actualChairSecondsElapsed: sec, actualChairMinutesElapsed: Math.floor(sec / 60) };
    set(() => done);
    try {
      await consultApi.save(done.isSignedAndLocked ? afterSigningRecord(done) : toCaseRecord(done));
    } catch (e) {
      toast(errorText(e), true);
      setBusy(false);
      return;
    }
    try {
      await consultApi.saveChair({
        chairNumber: done.assignedChairNumber, stylistName: 'Station Available', clientName: 'Open Chair', clientEmail: '', service: 'Ready for Next Guest',
        servicePrice: 0, estimatedDurationMinutes: 60, stage: 'Idle / Ready', alert: 'Sanitized & Prepped', minutesElapsed: 0, hasConflict: false, isChairActive: false, startTime: null,
      });
    } catch {
      /* the record is saved; the board refreshes next time */
    }
    qc.invalidateQueries({ queryKey: ['consult'] });
    toast(`Service completed in ${timerVerbose(sec)}! Saved to Salon & Client History.`);
    removeDraft(done.caseId);
    setBusy(false);
    // Practice consultations have no real client to book.
    if (done.practice) onFinish();
    else setBookNext(true);
  }

  return (
    <div className="cs-step">
      {bookNext && (
        <BookNextModal consultationId={s.caseId} salonId={s.salonId} fallbackServiceId={s.selectedServiceId}
          client={{ email: s.clientEmail, name: s.clientName, phone: s.clientPhone }} onDone={onFinish} />
      )}
      <StepHead badge="Screen 10 • Salon chair operations & audit" title="Chair Station Management"
        sub="Live stopwatch and chair station tracker recording on-chair duration and formula execution." />

      {s.isSignedAndLocked && (
        <div className="card warm row" style={{ gap: 12 }}>
          <FileText size={22} color="var(--bronze)" />
          <div className="grow">
            <p className="bold">Client summary</p>
            <p className="small muted">Print it, save it as a PDF, email it or text the client a secure link.</p>
          </div>
          <a className="btn btn-ghost btn-sm" href={`/app/consult/${encodeURIComponent(s.caseId)}/summary`} target="_blank" rel="noopener">Open summary</a>
        </div>
      )}

      <Card className="hero">
        <div className="row between wrap">
          <div className="row" style={{ minWidth: 0 }}>
            <Armchair size={24} />
            <div style={{ minWidth: 0 }}>
              <p className="eyebrow">Chair #{s.assignedChairNumber}</p>
              <h3 className="ellipsis" style={{ fontSize: 20 }}>{displayClientName(s.clientName, s.clientPhone)}</h3>
            </div>
          </div>
          <span className="pill dark" style={{ background: 'rgba(255,255,255,.12)', color: '#F5EFE7' }}>{running ? 'ON CHAIR (ACTIVE)' : 'CONSULTATION READY'}</span>
        </div>
        <div className="grid-2" style={{ marginTop: 18 }}>
          <div>
            <p className="eyebrow row" style={{ gap: 6 }}>
              {running && !s.isChairPaused && <span className="cs-live-dot" aria-hidden="true" />}
              {running ? (s.isChairPaused ? 'Timer paused' : 'Live timer') : 'Elapsed on chair'}
            </p>
            <p className="cs-timer" aria-live="off" style={{ marginTop: 8 }}>{timerText(secs)}</p>
            <p className="small muted">{timerVerbose(secs)}</p>
          </div>
          <div>
            <p className="eyebrow">Estimated duration</p>
            <p className="cs-timer" style={{ marginTop: 8, fontSize: 30 }}>{s.estimatedDurationMinutes}m 00s</p>
            <p className="small muted">Target: {s.estimatedDurationMinutes} mins</p>
          </div>
        </div>
        {!running ? (
          <div className="stack" style={{ marginTop: 18 }}>
            {stations.data && (
              <div className="row wrap">
                <label htmlFor="chair" className="small" style={{ color: '#F5EFE7' }}>Chair</label>
                <select id="chair" className="select" style={{ maxWidth: 220 }} value={s.assignedChairNumber}
                  onChange={(e) => set((x) => ({ ...x, assignedChairNumber: Number(e.target.value) }))}>
                  {stations.data.map((st) => (
                    <option key={st.chairNumber} value={st.chairNumber}>Chair {st.chairNumber}{st.isChairActive ? ` (busy: ${displayClientName(st.clientName)})` : ''}</option>
                  ))}
                </select>
              </div>
            )}
            {chairTaken && <p className="small" style={{ color: '#EAD7B8' }}>This chair is busy. Pick a free chair or finish the service in it first.</p>}
            <button className="btn btn-gold btn-block" disabled={chairTaken} onClick={start}><Play size={18} /> Seat Client & Start Live Timer</button>
          </div>
        ) : (
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn btn-ghost" style={{ flex: 2, color: '#F5EFE7', borderColor: 'rgba(255,255,255,.3)' }} onClick={togglePause}>
              {s.isChairPaused ? <Play size={18} /> : <Pause size={18} />} {s.isChairPaused ? 'Resume' : 'Pause'}
            </button>
            <button className="btn btn-gold" style={{ flex: 3 }} disabled={busy} onClick={complete}>
              <CheckCircle2 size={18} /> {busy ? 'Saving…' : 'Complete & Save'}
            </button>
          </div>
        )}
      </Card>

      <div className="grid-3">
        <Stat label="Today" value={numbers ? numbers.today : '…'} hint={numbers ? `${numbers.last30} in 30 days` : 'Loading'} />
        <Stat label="Avg clarity" value={numbers?.avgClarity ?? '—'} hint="Last 30 days" />
        <Stat label="Signed" value={numbers?.signedPct != null ? `${numbers.signedPct}%` : '—'} hint={numbers ? `${numbers.signed} of ${numbers.last30}` : 'Loading'} />
      </div>

      <div>
        <Label>Salon floor stations</Label>
        {stations.isLoading ? <Spinner /> : (
          <div className="stack" style={{ gap: 8 }}>
            {(stations.data ?? []).map((st) => {
              const mine = st.chairNumber === s.assignedChairNumber && running;
              return (
                <div key={st.chairNumber} className="card tight row">
                  <span className="avatar" style={{ width: 32, height: 32, fontSize: 13 }} aria-hidden="true">{st.chairNumber}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p className="bold ellipsis small">{displayClientName(st.clientName)} <span className="muted">• {st.service}</span></p>
                    <p className="tiny muted ellipsis">{st.stylistName} • {st.stage}</p>
                  </div>
                  {st.isChairActive || mine ? (
                    <span className="small num bold" style={{ color: 'var(--danger-text)' }}><Clock size={13} /> {timerVerbose(mine ? secs : stationSeconds(st))}</span>
                  ) : (
                    <Pill tone="ok">Ready</Pill>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="cs-actions">
        <button type="button" className="btn btn-ghost" onClick={back}>Back</button>
        <button type="button" className="btn btn-ghost" onClick={onFinish}>Return to Dashboard</button>
      </div>
    </div>
  );
}

