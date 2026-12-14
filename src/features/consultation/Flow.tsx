// The 10-step consultation flow host (NativeConsultationFlowScreen): progress, jump between steps, exit.
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FlaskConical, Layers, Lock, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { useSupervised } from '@/lib/features';
import { Confirm, Empty, Modal, Spinner, useToast } from '@/components/ui';
import { consultApi, loadDraft, saveDraft, useDraft } from './data';
import { applyApprovedResults, applySupervision, fromRecord, unconfirmedConflicts, unconfirmedMessage } from './model';
import { fetchProductLines, productLinesKey } from './productLines';
import { Step01, Step02, Step03, Step04, Step05, Step06, type StepProps } from './StepsIntake';
import { Step07 } from './StepAi';
import { Step08, Step09, Step10 } from './StepsClose';
import './consult.css';

export const STEP_TITLES = [
  '01 • Start Consultation',
  '02 • Your Vision',
  '03 • Inspiration',
  '04 • Lifestyle Habits',
  '05 • Hair History',
  '06 • Pro Assessment',
  '07 • Clarity Analysis',
  '08 • Shared Summary',
  '09 • Confidence Check',
  '10 • Chair Operations',
];

export default function ConsultFlow() {
  const { id = '' } = useParams();
  const caseId = decodeURIComponent(id);
  const { user } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [s, set, replace] = useDraft(caseId, loadDraft(caseId));
  const [missing, setMissing] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const isStudent = useSupervised(); // students, and stylists whose work needs approval
  const qc = useQueryClient();
  const salonForLines = s?.salonId ?? null;

  // The salon's product lines, loaded once at the start (the AI prompt and the product boxes use them).
  useEffect(() => {
    qc.prefetchQuery({ queryKey: productLinesKey(salonForLines), queryFn: () => fetchProductLines(salonForLines), staleTime: 5 * 60_000 });
  }, [qc, salonForLines]);

  // Not started in this tab: rebuild from the saved record.
  useEffect(() => {
    if (s) return;
    let gone = false;
    consultApi
      .list(user?.salonId)
      .then((list) => {
        if (gone) return;
        const r = list.find((x) => x.id === caseId);
        if (!r) return setMissing("This consultation isn't saved yet on the server and isn't open in this browser tab.");
        const st = fromRecord(r, { student: isStudent });
        saveDraft(st);
        replace(st);
      })
      .catch((e) => !gone && setMissing((e as Error).message));
    return () => {
      gone = true;
    };
  }, [s, caseId, user?.salonId, isStudent, replace]);

  // A student waiting for approval: check the decision once when the flow opens.
  const waiting = !!s && s.performedByStudent && s.supervisionStatus === 'REQUESTED';
  useEffect(() => {
    if (!waiting) return;
    consultApi.supervision(caseId).then((r) => {
      set((x) => {
        let n = applySupervision(x, r);
        if (n.supervisionStatus === 'APPROVED') n = applyApprovedResults(n, r.consultation as Record<string, unknown> | null);
        return n;
      });
    }).catch(() => undefined);
  }, [waiting, caseId, set]);

  if (missing) {
    return <Empty title="Consultation not found" message={missing} action={<button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}>Back to consultations</button>} />;
  }
  if (!s) return <Spinner />;

  const asked = Math.min(9, Math.max(0, (Number(params.get('step')) || 1) - 1));
  // Signed consultations are locked (as in the mobile app): only the chair station stays open.
  // Opened by link at a client-facing step before approval: stay on the analysis step.
  const open = s.isSignedAndLocked ? [] : unconfirmedConflicts(s);
  const idx = s.isSignedAndLocked ? 9 : asked >= 7 && ((s.performedByStudent && s.supervisionStatus !== 'APPROVED') || open.length > 0) ? 6 : asked;

  /** Students reach the client-facing steps (shared summary onward) only after approval. */
  const blocked = (i: number) => {
    if (s.isSignedAndLocked && i < 9) {
      toast('This consultation is signed and locked. Add an amendment on the record to note a change.', true);
      return true;
    }
    if (i >= 7 && s.performedByStudent && s.supervisionStatus !== 'APPROVED') {
      toast('Submit the consultation for approval first. The client sees the plan once it is approved.', true);
      return true;
    }
    if (i >= 7 && open.length > 0) {
      toast(unconfirmedMessage(open), true);
      if (idx !== 6) setParams({ step: '7' }, { replace: true });
      return true;
    }
    return false;
  };
  const go = (i: number) => {
    const n = Math.min(9, Math.max(0, i));
    if (blocked(n)) return;
    setParams({ step: String(n + 1) }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const next = () => idx < 9 && go(idx + 1);
  const back = () => (idx > 0 ? go(idx - 1) : setExitOpen(true));
  const finish = () => nav('/app/consult');

  const props: StepProps = { s, set, next, back };
  const step = [
    <Step01 key={0} {...props} />, <Step02 key={1} {...props} />, <Step03 key={2} {...props} />, <Step04 key={3} {...props} />,
    <Step05 key={4} {...props} />, <Step06 key={5} {...props} />, <Step07 key={6} {...props} />, <Step08 key={7} {...props} />,
    <Step09 key={8} {...props} />, <Step10 key={9} {...props} onFinish={finish} />,
  ][idx];

  const rail = (onPick: (i: number) => void, side?: boolean) => (
    <nav className={`cs-rail ${side ? 'cs-wide' : ''}`} aria-label="Consultation steps">
      {STEP_TITLES.map((t, i) => {
        const lockedStep = i >= 7 && s.performedByStudent && s.supervisionStatus !== 'APPROVED';
        return (
          <button key={t} type="button" aria-current={i === idx ? 'step' : undefined} className={lockedStep ? 'locked' : ''} onClick={() => onPick(i)}>
            <span className="n">{i + 1}</span>
            <span className="grow">{t.split('• ')[1]}</span>
            {lockedStep && <Lock size={14} aria-label="Needs approval" />}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <div className="cs-top">
        <div className="row t">
          <button className="icon-btn" aria-label="Back" onClick={back}><ArrowLeft size={18} /></button>
          <div style={{ minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="eyebrow">Step {idx + 1} of 10</span>
              <span className="cs-badge" style={{ padding: '2px 8px', fontSize: 10 }}><span className="ellipsis">{s.salonName}</span></span>
            </div>
            <h1 className="ellipsis">{STEP_TITLES[idx].split('• ')[1]}</h1>
          </div>
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm cs-only-narrow" onClick={() => setJumpOpen(true)}><Layers size={16} /> Steps</button>
          <button className="icon-btn" aria-label="Exit consultation" onClick={() => setExitOpen(true)}><X size={18} /></button>
        </div>
      </div>
      <div className="cs-progress" role="progressbar" aria-valuemin={1} aria-valuemax={10} aria-valuenow={idx + 1} aria-label="Consultation progress">
        <span style={{ width: `${((idx + 1) / 10) * 100}%` }} />
      </div>
      <div className="cs-flow">
        {rail(go, true)}
        <div className="cs-main">
          {s.practice && (
            <div className="cs-practice" role="note">
              <FlaskConical size={16} aria-hidden="true" /> Practice — not a real client
            </div>
          )}
          {step}
        </div>
      </div>

      <Modal open={jumpOpen} onClose={() => setJumpOpen(false)} title="Jump to Consultation Step">
        {rail((i) => { setJumpOpen(false); go(i); })}
      </Modal>
      <Confirm
        open={exitOpen}
        title="Exit Consultation?"
        message={s.isSignedAndLocked
          ? 'This consultation is signed. You can come back to the chair station from the Consultation Hub.'
          : 'Exiting now will keep current state in this browser tab, but this consultation is not yet locked.'}
        confirm="Exit to Dashboard"
        danger
        onConfirm={() => { setExitOpen(false); finish(); }}
        onClose={() => setExitOpen(false)}
      />
    </>
  );
}
