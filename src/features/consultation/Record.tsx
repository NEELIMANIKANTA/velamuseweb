// One consultation record, staff view (the hub's case-details sheet plus the signed record).
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Armchair, ArrowLeft, ClipboardCheck, FilePlus2, FileText, FlaskConical, Pencil, ShieldCheck, Sparkles, User as UserIcon, Verified } from 'lucide-react';
import { errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { useSupervised } from '@/lib/features';
import { dateTime, usd } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { consultApi, loadDraft } from './data';
import {
  BUCKET_KEYS, displayClientName, effectiveConclusion, formattedDate, formattedTime, hasMenCut, hasTexture, readColorPlan, readInspirationRefs, readMenCut, readResolutions,
  readRollerSet, readTexture, type CaseRecord,
} from './model';
import { pngSrc, RiskItem } from './parts';
import { AgreedCard, ColorPlanCard, MenCutCard, RollerSetCard } from './Agreed';
import { supervisionLabel, supervisionTone } from './Hub';
import { InsPicture } from '@/features/client/InspirationParts';
import { lookSrc } from '@/features/client/inspirationApi';
import './consult.css';

const BUCKET_LABELS: Record<string, string> = {
  serviceToday: 'Service today', targetShape: 'Target look', maintenance: 'Maintenance', atHomeRoutine: 'At-home routine', roadmap: 'Roadmap', investment: 'Investment',
};

export default function ConsultRecord() {
  const { id = '' } = useParams();
  const caseId = decodeURIComponent(id);
  const { user } = useAuth();
  const supervised = useSupervised();
  const nav = useNavigate();
  const salonId = user?.salonId ?? null;
  const list = useQuery({ queryKey: ['consult', 'list', salonId], queryFn: () => consultApi.list(salonId) });
  const c = list.data?.find((x) => x.id === caseId);

  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorState error={errorText(list.error)} onRetry={() => list.refetch()} />;
  if (!c) {
    const draft = loadDraft(caseId);
    return (
      <Empty title="Consultation not found" message={draft ? 'This consultation is still in progress in this browser tab.' : "It may belong to another salon or hasn't been saved yet."}
        action={draft
          ? <button className="btn btn-primary btn-sm" onClick={() => nav(`/app/consult/${encodeURIComponent(caseId)}/edit`)}>Continue consultation</button>
          : <button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}>Back to consultations</button>} />
    );
  }

  const canSupervise = !supervised && user?.activeRole !== 'ROLE_CLIENT';
  const professional = hasRole(user, 'ROLE_STYLIST', 'ROLE_MANAGER') && user?.activeRole !== 'ROLE_STUDENT';
  const name = displayClientName(c.clientName, c.clientPhone);
  const clarity = c.clarityScore ?? 0;
  const enc = encodeURIComponent(c.id);
  const agreed = readResolutions(c.conflictResolutions);
  const cut = readMenCut(c.menCutDetails);
  const roller = readRollerSet(c.rollerSet);
  const texture = readTexture(c.textureProfile);
  const color = readColorPlan(c);
  const refs = readInspirationRefs(c.inspirationRefs);

  return (
    <>
      <PageHeader
        eyebrow={`${formattedDate(c.date)}${c.time ? ` at ${formattedTime(c.time)}` : ''} • #${c.id}`}
        title={name}
        sub={`${c.service ?? ''} • ${c.salonName ?? ''}`}
        actions={
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}><ArrowLeft size={16} /> Back</button>
            {canSupervise && c.supervisionStatus === 'REQUESTED' && (
              <button className="btn btn-primary btn-sm" onClick={() => nav(`/app/consult/${enc}/review`)}><ClipboardCheck size={16} /> Review</button>
            )}
            {!c.locked && user?.activeRole !== 'ROLE_ADMIN' && (
              <button className="btn btn-primary btn-sm" onClick={() => nav(`/app/consult/${enc}/edit`)}><Pencil size={16} /> Continue consultation</button>
            )}
            {c.locked && user?.activeRole !== 'ROLE_ADMIN' && (
              <button className="btn btn-ghost btn-sm" onClick={() => nav(`/app/consult/${enc}/edit?step=10`)}><Armchair size={16} /> Chair station</button>
            )}
          </>
        }
      />
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <div className="row wrap" style={{ gap: 6 }}>
            <Pill tone={clarity >= 85 ? 'ok' : clarity >= 70 ? 'warn' : 'danger'}>{clarity}% Clarity</Pill>
            {c.locked ? <Pill tone="ok"><ShieldCheck size={13} /> Signed & locked</Pill> : <Pill tone="warn">Not signed</Pill>}
            {c.supervisionStatus && <Pill tone={supervisionTone(c.supervisionStatus)}>{supervisionLabel(c.supervisionStatus)}{c.supervisorName ? ` • ${c.supervisorName}` : ''}</Pill>}
            {c.status && <Pill tone="neutral">{c.status}</Pill>}
            {c.practice && <Pill tone="info"><FlaskConical size={13} /> Practice</Pill>}
          </div>
          {c.practice && <Banner tone="info"><FlaskConical size={18} /> Practice consultation with a sample client. It is not a real client and is left out of salon numbers.</Banner>}

          {(c.stylistConclusion || c.clientSummary) && (
            <Card className="warm">
              <div className="row between">
                <p className="cs-label" style={{ margin: 0 }}>
                  {c.stylistConclusion ? <><Verified size={14} /> Stylist clinical conclusion</> : <><Sparkles size={14} /> Executive consultation summary</>}
                </p>
                <Pill tone={c.stylistConclusion ? 'ok' : 'info'}>{c.stylistConclusion ? 'STYLIST' : 'AI SUMMARY'}</Pill>
              </div>
              <p style={{ marginTop: 8, fontWeight: 600 }}>{effectiveConclusion(c)}</p>
            </Card>
          )}

          <Card>
            <p className="cs-label">Agreed chemical formula</p>
            <p className="bold">{c.agreedFormula || 'Standard dimensional formulation'}</p>
            <p className="cs-label" style={{ marginTop: 16 }}>Service details & duration</p>
            <p className="small">{c.service} • {c.durationMinutes ?? 0} mins on chair • {usd(c.servicePrice ?? 0)}</p>
            <p className="cs-label" style={{ marginTop: 16 }}>Stylist & client alignment</p>
            <p className="small">Client: {c.clientConfidence ?? 0}/5 Stars • Stylist: {c.proConfidence ?? 0}/5 Stars</p>
            <p className="cs-label" style={{ marginTop: 16 }}>People</p>
            <p className="small">Stylist: {c.stylistName ?? '-'}{c.assignedChairNumber ? ` • Chair ${c.assignedChairNumber}` : ''}</p>
            <p className="small muted">{[c.clientEmail && !c.clientEmail.includes('@vela.salon') ? c.clientEmail : '', c.clientPhone].filter(Boolean).join(' • ')}</p>
            {c.notes && (
              <>
                <p className="cs-label" style={{ marginTop: 16 }}>Notes for the chair</p>
                <p className="small">{c.notes}</p>
              </>
            )}
          </Card>

          {(c.conflicts?.length ?? 0) > 0 && (
            <div className="stack">
              <p className="cs-label" style={{ margin: 0 }}>Resolved safety conflicts</p>
              {c.conflicts!.map((x, i) => <RiskItem key={i} c={x} />)}
            </div>
          )}

          <AgreedCard items={agreed} />
          {color && <ColorPlanCard plan={color} staff />}
          {cut && hasMenCut(cut) && <MenCutCard m={cut} />}
          {roller && roller.planned && <RollerSetCard r={roller} />}
          {((texture && hasTexture(texture)) || c.inspirationFinish || (c.language && c.language !== 'English')) && (
            <Card>
              <p className="cs-label">Hair & consultation details</p>
              <dl className="cs-kv">
                {texture?.curlPattern && <><dt>Natural texture</dt><dd>{texture.curlPattern}</dd></>}
                {texture?.damageLevel && <><dt>Current damage</dt><dd>{texture.damageLevel}</dd></>}
                {texture?.heatHistory && <><dt>Heat use</dt><dd>{texture.heatHistory}</dd></>}
                {c.inspirationFinish && <><dt>Inspiration photo</dt><dd>{c.inspirationFinish}</dd></>}
                {c.language && c.language !== 'English' && <><dt>Language</dt><dd>{c.language}</dd></>}
              </dl>
            </Card>
          )}

          {refs.length > 0 && (
            <Card>
              <p className="cs-label">Inspiration references</p>
              <div className="ins-refs">
                {refs.map((r) => (
                  <div key={`${r.kind}-${r.id}`} className="ins-ref">
                    {r.kind === 'LOOK' ? (
                      <InsPicture src={lookSrc(r.imageUrl)} alt={r.title} />
                    ) : (
                      <InsPicture src={null} alt="" placeholder={<><UserIcon size={20} aria-hidden="true" /><span>Client photo</span></>} />
                    )}
                    <span className="tiny">{r.kind === 'CLIENT_PHOTO' ? 'Client photo from their board' : r.title}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {c.imageAnalysisNotes && (
            <Card>
              <p className="cs-label">Photo analysis</p>
              <p className="small">{c.imageAnalysisNotes}</p>
            </Card>
          )}
        </div>

        <div className="stack-lg">
          {c.summary && (
            <Card>
              <p className="cs-label">Shared plan</p>
              <dl className="cs-kv">
                {BUCKET_KEYS.map((k) => (
                  <div key={k} style={{ display: 'contents' }}>
                    <dt>{BUCKET_LABELS[k]}</dt>
                    <dd>{c.summary?.[k] || '—'}</dd>
                  </div>
                ))}
              </dl>
              {(c.prescribedProducts?.length ?? 0) > 0 && (
                <>
                  <p className="cs-label" style={{ marginTop: 14 }}>Prescribed salon products</p>
                  <div className="cs-tags">{c.prescribedProducts!.map((p) => <span key={p} className="cs-tag">{p}</span>)}</div>
                </>
              )}
            </Card>
          )}
          {c.locked ? <SignedRecord c={c} canAmend={professional && c.salonId === user?.salonId} /> : (
            <Banner tone="info">Not signed yet. The client and professional sign on step 09; the plan is locked after that.</Banner>
          )}
        </div>
      </div>
    </>
  );
}

function SignedRecord({ c, canAmend }: { c: CaseRecord; canAmend: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const sig = useQuery({ queryKey: ['consult', 'signature', c.id], queryFn: () => consultApi.signature(c.id) });
  const am = useQuery({ queryKey: ['consult', 'amendments', c.id], queryFn: () => consultApi.amendments(c.id) });
  const add = useMutation({
    mutationFn: () => consultApi.addAmendment(c.id, reason.trim()),
    onSuccess: () => {
      toast('Amendment added');
      setOpen(false);
      setReason('');
      qc.invalidateQueries({ queryKey: ['consult', 'amendments', c.id] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <>
      <Section title="Signed consultation record" action={
        <button className="btn btn-primary btn-sm" onClick={() => navigate(`/app/consult/${encodeURIComponent(c.id)}/summary`)}><FileText size={16} /> Client summary</button>
      }>
        <Card>
          {sig.isLoading ? <Spinner /> : sig.error ? <p className="small muted">{errorText(sig.error)}</p> : sig.data && (
            <div className="stack">
              <dl className="cs-kv">
                <dt>Signed</dt><dd>{sig.data.signedAt ? dateTime(sig.data.signedAt) : '-'}</dd>
                <dt>Client</dt><dd>{sig.data.clientSignerName ?? '-'}</dd>
                {sig.data.performerName && <><dt>Done by</dt><dd>{sig.data.performerName} (confirmed the approved plan{sig.data.performerConfirmedAt ? ` ${dateTime(sig.data.performerConfirmedAt)}` : ''})</dd></>}
                <dt>{sig.data.performerName ? 'Approved and signed by' : 'Professional'}</dt><dd>{sig.data.signedByName ?? '-'}</dd>
                <dt>Photos shared with AI</dt><dd>{sig.data.photoConsent ? 'Yes' : 'No'}</dd>
                <dt>Consent wording</dt><dd>{sig.data.consentVersion ?? '-'}</dd>
                <dt>Record fingerprint</dt><dd className="tiny" style={{ fontFamily: 'ui-monospace, monospace' }}>{sig.data.contentHash ?? '-'}</dd>
                {sig.data.signedDevice && <><dt>Device</dt><dd className="small">{sig.data.signedDevice}</dd></>}
              </dl>
              {sig.data.clientSignature && (
                <div><p className="cs-label">Client signature</p><img className="cs-sig-img" src={pngSrc(sig.data.clientSignature)} alt={`Signature of ${sig.data.clientSignerName ?? 'the client'}`} /></div>
              )}
              {sig.data.stylistSignature && (
                <div><p className="cs-label">Professional signature</p><img className="cs-sig-img" src={pngSrc(sig.data.stylistSignature)} alt={`Signature of ${sig.data.signedByName ?? 'the professional'}`} /></div>
              )}
            </div>
          )}
        </Card>
      </Section>
      <Section title="Amendments" count={am.data?.length} action={canAmend ? <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><FilePlus2 size={16} /> Add amendment</button> : undefined}>
        {am.isLoading ? <Spinner /> : am.error ? <p className="small muted">{errorText(am.error)}</p> : !am.data?.length ? (
          <p className="small muted">No changes since signing.</p>
        ) : (
          <div className="stack">
            {am.data.map((a) => (
              <div key={a.id} className="card warm tight">
                <p className="tiny muted">{a.createdAt ? dateTime(a.createdAt) : ''} • {a.authorName ?? ''}</p>
                <p className="small" style={{ marginTop: 4 }}>{a.reason}</p>
                {a.changes && Object.keys(a.changes).length > 0 && (
                  <p className="tiny muted" style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>
                    {Object.entries(a.changes).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="tiny muted" style={{ marginTop: 10 }}>The client can ask the salon for a paper or PDF copy of this record at any time. Open Client summary to print it, save it as a PDF, email it or text a secure link.</p>
      </Section>
      <Modal open={open} onClose={() => setOpen(false)} title="Add amendment" actions={
        <>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={!reason.trim() || add.isPending} onClick={() => add.mutate()}>{add.isPending ? 'Saving…' : 'Add amendment'}</button>
        </>
      }>
        <p className="small muted">The signed plan can't change. Add a dated correction instead; the client sees it with their record.</p>
        <Field label="What changed and why" htmlFor="am-reason" hint={`${reason.length}/500`}>
          <textarea id="am-reason" className="textarea" rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
