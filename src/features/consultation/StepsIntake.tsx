// Steps 01–06: start, vision, inspiration photos, lifestyle, hair history, hands-on assessment.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BadgeCheck, Camera, CheckCircle2, ChevronDown, ChevronUp, Circle, Copy, FlaskConical, Image as ImageIcon, Pencil, RefreshCw, ShieldAlert, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react';
import { errorText } from '@/lib/api';
import { usd } from '@/lib/format';
import { Avatar, Field, Modal, Pill, Switch, useToast } from '@/components/ui';
import { consultApi, type Updater } from './data';
import {
  allergyConflicts, audienceMatches, chemicalService, colorAuto, colorLift, colorPlanned, displayClientName, displayClientSubtitle, effectivePrice, emptyTestPiece, FOAM_DECLINED_STATEMENT,
  HAIR_INTEGRITY_ACK, HAIR_INTEGRITY_FRAGILE_ACTION, HAIR_INTEGRITY_OVER_ACTION, HAIR_INTEGRITY_SIGNS, hairIntegrityOf, zonesText,
  heatOnDamagedHair, isMen, MAX_SERVICES, moveService, normalizeZones, toggleService, toPick, withServices, rollerSetAuto, rollerSetPlanned, ROLLER_EXPECTATIONS, servicesFor, setGender, testPieceOf, uploadedImageCount,
  type AllergyStatus, type ColorZone, type ConsultState, type PatchTest, type Gender, type MenCutDetails, type Photo, type ServiceLite, type TestPieceInput, type TextureProfile,
} from './model';
import { jpegSrc, Label, ManyOf, NextBar, OneOf, Range, StepHead, toggle } from './parts';
import { MAN_BUN, useConsultOptions, withChosen, zoneNamesFrom, type OptionItem } from './options';
import { productName, useProductLines } from './productLines';
import { InspirationRefsCard } from './InspirationRefs';
import { checkPhoto, describedName, FIX_WORD, PROBLEM_TEXT, type PhotoCheck } from './photoQuality';

export interface StepProps {
  s: ConsultState;
  set: Updater;
  next: () => void;
  back: () => void;
}

const pickService = (s: ConsultState, svc: ServiceLite): ConsultState => withServices(s, [toPick(svc)]);

// ------------------------------------------------------------------ 01

export function Step01({ s, set, next, back }: StepProps) {
  const services = useQuery({ queryKey: ['consult', 'services', s.salonId], queryFn: () => consultApi.services(s.salonId) });
  const [editing, setEditing] = useState(false);
  const list = services.data ?? [];
  const shown = servicesFor(list, s.clientGender);
  // Older drafts and records have one service and no list: start the list from it.
  useEffect(() => {
    if (s.services.length || !list.length || s.isSignedAndLocked) return;
    const match = list.find((svc) => svc.id === s.selectedServiceId) ?? list.find((svc) => svc.name === s.serviceCategory);
    if (match) set((x) => (x.services.length ? x : withServices(x, [toPick(match)])));
  }, [list, s.services.length, s.selectedServiceId, s.serviceCategory, s.isSignedAndLocked, set]);
  const languages = withChosen(useConsultOptions().labels('intake.languages'), s.language);
  return (
    <div className="cs-step">
      <StepHead badge="Screen 01 • Intake initialization" title="Start Consultation" sub="Verify client identity and select the service scope for this salon session." />

      <div className="card row">
        <Avatar name={displayClientName(s.clientName, s.clientPhone)} size={52} />
        <div className="grow" style={{ minWidth: 0 }}>
          <p className="bold" style={{ fontSize: 17 }}>{displayClientName(s.clientName, s.clientPhone)}</p>
          <p className="small" style={{ color: /^\d|^\+/.test(displayClientSubtitle(s)) ? 'var(--bronze)' : 'var(--muted)' }}>{displayClientSubtitle(s)}</p>
          <p className="tiny muted">Case ID: #{s.caseId} • {s.salonName}</p>
        </div>
        <button className="icon-btn" aria-label="Edit client info" onClick={() => setEditing(true)} disabled={s.isSignedAndLocked}><Pencil size={18} /></button>
      </div>

      <div className="card row">
        <BadgeCheck size={20} color="var(--bronze)" />
        <div className="grow">
          <p className="cs-label" style={{ margin: 0 }}>Assigned stylist</p>
          <p className="bold">{s.assignedStylist}</p>
        </div>
        <Pill tone="ok">Verified</Pill>
      </div>

      <div>
        <Label>Consultation focus & gender</Label>
        <p className="small muted" style={{ marginBottom: 8 }}>Adapts all 10 consultation diagnostic screens, questions, and trichology rules.</p>
        <div className="cs-seg3" role="group" aria-label="Consultation focus">
          {(['Women', 'Men', 'Unisex'] as Gender[]).map((g) => (
            <button key={g} type="button" aria-pressed={s.clientGender === g} disabled={s.isSignedAndLocked} onClick={() => set((x) => {
              let n = setGender(x, g);
              const f = list.filter((svc) => audienceMatches(svc, g));
              const kept = n.services.filter((p) => f.some((svc) => svc.id === p.id));
              if (kept.length && kept.length !== n.services.length) n = withServices(n, kept);
              else if (f.length && !kept.length) n = pickService(n, f[0]);
              return n;
            })}>{g}</button>
          ))}
        </div>
      </div>

      <div>
        <div className="row between"><Label>Services for this visit</Label><span className="tiny muted">{s.clientGender} Catalog</span></div>
        <p className="small muted" style={{ marginBottom: 8 }}>Pick every service the client is having today (up to {MAX_SERVICES}). The questions and the AI plan adjust to the mix.</p>
        {services.isLoading ? (
          <div className="progress" aria-label="Loading services"><span style={{ width: '40%' }} /></div>
        ) : services.error ? (
          <p className="small muted">{errorText(services.error)}</p>
        ) : !list.length ? (
          <div className="card warm tight small">No services configured for this salon.</div>
        ) : (
          <div className="cs-options" role="group" aria-label="Services">
            {shown.map((svc) => {
              const on = s.services.length ? s.services.some((p) => p.id === svc.id)
                : s.selectedServiceId === svc.id || (s.selectedServiceId == null && s.serviceCategory === svc.name);
              const full = !on && s.services.length >= MAX_SERVICES;
              return (
                <button key={svc.id} type="button" role="checkbox" aria-checked={on} className="cs-option" disabled={s.isSignedAndLocked || full}
                  onClick={() => set((x) => toggleService(x.services.length ? x : pickService(x, svc), svc))}>
                  {on ? <CheckCircle2 size={20} color="var(--bronze)" /> : <Circle size={20} color="var(--soft)" />}
                  <div className="grow">
                    <p className="bold">{svc.name}</p>
                    {svc.description && <p className="small muted">{svc.description}</p>}
                    <p className="tiny muted">{svc.durationMinutes} mins • {usd(effectivePrice(svc))}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {s.services.length > 1 && (
          <div className="card warm tight" style={{ marginTop: 10 }}>
            <p className="cs-label" style={{ margin: 0 }}>Order today</p>
            <ol className="cs-svc-order">
              {s.services.map((p, i) => (
                <li key={`${p.id}-${p.name}`}>
                  <span className="grow">{p.name}</span>
                  <span className="tiny muted">{p.durationMinutes} mins</span>
                  <button type="button" className="icon-btn" aria-label={`Move ${p.name} earlier`} disabled={i === 0 || s.isSignedAndLocked} onClick={() => set((x) => moveService(x, i, -1))}><ChevronUp size={16} /></button>
                  <button type="button" className="icon-btn" aria-label={`Move ${p.name} later`} disabled={i === s.services.length - 1 || s.isSignedAndLocked} onClick={() => set((x) => moveService(x, i, 1))}><ChevronDown size={16} /></button>
                </li>
              ))}
            </ol>
            <p className="small bold">{s.services.length} services • {s.estimatedDurationMinutes} mins • {usd(s.servicePrice)}</p>
          </div>
        )}
      </div>

      <div>
        <Label>Consultation language</Label>
        <div className="chips" role="group" aria-label="Consultation language">
          {languages.map((l) => (
            <button key={l} type="button" className="chip" aria-pressed={s.language === l} onClick={() => set((x) => ({ ...x, language: l }))}>{l}</button>
          ))}
        </div>
      </div>

      <NextBar onBack={back} onNext={next} label="Next: Express Vision" />
      <EditClient key={String(editing)} open={editing} s={s} set={set} onClose={() => setEditing(false)} />
    </div>
  );
}

function EditClient({ open, s, set, onClose }: { open: boolean; s: ConsultState; set: Updater; onClose: () => void }) {
  const auto = s.clientEmail.includes('@vela.salon') || s.clientEmail.startsWith('guest_');
  const [name, setName] = useState(s.clientName === 'Walk-in Guest' ? '' : s.clientName);
  const [phone, setPhone] = useState(s.clientPhone);
  const [email, setEmail] = useState(auto ? '' : s.clientEmail);
  return (
    <Modal open={open} onClose={onClose} title="Edit Client Information" actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={() => {
          const n = name.trim();
          const p = phone.trim();
          const e = email.trim();
          set((x) => ({ ...x, clientName: n || p || 'Walk-in Guest', clientPhone: p, clientEmail: e || x.clientEmail }));
          onClose();
        }}>Save</button>
      </>
    }>
      <div className="stack">
        <Field label="Client Full Name" htmlFor="ec-name"><input id="ec-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter name (or leave empty to use phone)" /></Field>
        <Field label="Phone Number" htmlFor="ec-phone"><input id="ec-phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555-0199 (Optional)" /></Field>
        <Field label="Email Address" htmlFor="ec-email"><input id="ec-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com (Optional)" /></Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ 02

export function Step02({ s, set, next, back }: StepProps) {
  const men = isMen(s);
  const o = useConsultOptions();
  const loves = withChosen(o.labels(men ? 'vision.loves.men' : 'vision.loves.women'), s.currentLoves);
  const vibes = withChosen(o.labels(men ? 'vision.vibes.men' : 'vision.vibes.women'), s.selectedVibes);
  const deal = withChosen(o.labels(men ? 'vision.dealbreakers.men' : 'vision.dealbreakers.women'), s.dealbreakers);
  const fades = withChosen(o.labels('vision.fades'), s.fadeProfile);
  // Step 04's beard routine writes the same answer; don't show its choice here as an extra chip.
  const beards = withChosen(o.labels('vision.beards'), s.beardStyle, o.labels('lifestyle.men.beardRoutine'));
  const v = s.transformationLevel;
  const tLabel = men ? (v <= 1.5 ? 'Clean Maintenance' : v <= 3.5 ? 'Taper & Restyle' : 'Complete Restyle') : v <= 1.5 ? 'Subtle Refresh' : v <= 3.5 ? 'Moderate Evolution' : 'Dramatic Overhaul';
  return (
    <div className="cs-step">
      <StepHead
        badge={`Screen 02 • ${s.clientGender} vision intake`}
        title={men ? "Men's Cut & Beard Vision" : 'Your Vision & Feelings'}
        sub={men ? 'Select your target fade, beard contours, and look intensity without salon jargon.' : 'Express desired style in emotional words rather than industry jargon.'}
      />
      {men && (
        <>
          <div><Label>Target fade & taper profile</Label>
            <OneOf label="Fade profile" options={fades} value={s.fadeProfile} onChange={(x) => set((p) => ({ ...p, fadeProfile: x }))} /></div>
          <div><Label>Beard & facial hair profile</Label>
            <OneOf label="Beard style" options={beards} value={s.beardStyle} onChange={(x) => set((p) => ({ ...p, beardStyle: x }))} /></div>
          <MenCutForm s={s} set={set} />
        </>
      )}
      <div className="card">
        <div className="row between wrap">
          <label className="cs-label" htmlFor="tl" style={{ margin: 0 }}>{men ? 'Cut transformation degree' : 'Transformation level'}</label>
          <Pill tone="dark">{v.toFixed(1)} • {tLabel}</Pill>
        </div>
        <Range id="tl" label="Transformation level" value={v} min={1} max={5} step={0.5} onChange={(x) => set((p) => ({ ...p, transformationLevel: x }))}
          left={men ? '1.0 (Quick Tidy)' : '1.0 (Subtle Refresh)'} right={men ? '5.0 (Full Overhaul)' : '5.0 (Dramatic Overhaul)'} />
      </div>
      <div><Label>{men ? 'What do you value in your current hair / beard?' : 'What do you love about your natural hair?'}</Label>
        <ManyOf label="Loves" options={loves} values={s.currentLoves} onToggle={(x) => set((p) => ({ ...p, currentLoves: toggle(p.currentLoves, x) }))} /></div>
      <div><Label>Desired vibes & aesthetic</Label>
        <ManyOf label="Vibes" options={vibes} values={s.selectedVibes} onToggle={(x) => set((p) => ({ ...p, selectedVibes: toggle(p.selectedVibes, x) }))} /></div>
      <div><Label danger>Non-negotiable dealbreakers</Label>
        <ManyOf label="Dealbreakers" variant="avoid" options={deal} values={s.dealbreakers} onToggle={(x) => set((p) => ({ ...p, dealbreakers: toggle(p.dealbreakers, x) }))} /></div>
      <Field label="Additional notes for your stylist" htmlFor="cn">
        <textarea id="cn" className="textarea" rows={3} value={s.customNotes} onChange={(e) => set((p) => ({ ...p, customNotes: e.target.value }))}
          placeholder="e.g., I want face framing pieces that hit my cheekbones..." />
      </Field>
      <NextBar onBack={back} onNext={next} label="Next: Visual Inspiration" />
    </div>
  );
}

// ------------------------------------------------------------------ 03

type Slot = 'inspirationImage' | 'scalpImage' | 'currentHairImage';

const SLOTS: { key: Slot; title: string; empty: string; hint: string; dialog: string }[] = [
  { key: 'inspirationImage', title: '1. Reference Look (Inspiration)', empty: '1. Attach Reference / Target Look Photo', hint: 'Desired cut, fade, balayage, or style goal', dialog: 'Attach Reference Inspiration Look' },
  { key: 'scalpImage', title: '2. Scalp & Roots Snapshot', empty: '2. Scalp & Roots Close-up', hint: 'Helps AI diagnose follicle health, oiliness & root demarcation', dialog: 'Capture Scalp & Roots Diagnostic Photo' },
  { key: 'currentHairImage', title: '3. Face & Current Hair Profile', empty: '3. Face & Current Hair Snapshot', hint: 'Verifies face shape, current hair length, density & texture', dialog: 'Capture Client Face & Hair Profile' },
];

export function Step03({ s, set, next, back }: StepProps) {
  const toast = useToast();
  const men = isMen(s);
  const o = useConsultOptions();
  const likes = o.labels(men ? 'inspiration.likes.men' : 'inspiration.likes.women');
  const dislikes = o.labels(men ? 'inspiration.dislikes.men' : 'inspiration.dislikes.women');
  const [tag, setTag] = useState('');
  const customLikes = s.likedFeatures.filter((f) => !likes.includes(f));
  const customDislikes = s.dislikedFeatures.filter((f) => !dislikes.includes(f));

  function addTag(love: boolean) {
    const t = tag.trim();
    if (!t) return toast("Please type a feature annotation first (e.g. 'Subtle dimension')", true);
    set((p) => love
      ? { ...p, dislikedFeatures: p.dislikedFeatures.filter((x) => x !== t), likedFeatures: p.likedFeatures.includes(t) ? p.likedFeatures : [...p.likedFeatures, t] }
      : { ...p, likedFeatures: p.likedFeatures.filter((x) => x !== t), dislikedFeatures: p.dislikedFeatures.includes(t) ? p.dislikedFeatures : [...p.dislikedFeatures, t] });
    setTag('');
    toast(love ? `Added "${t}" to Loved features` : `Added "${t}" to Avoided features`);
  }

  return (
    <div className="cs-step">
      <StepHead badge={`Screen 03 • ${s.clientGender} visual alignment`} title="Show Us What You Mean"
        sub="Attach real reference photos for Gemini / ChatGPT multimodal AI visual parsing and annotate details." />
      <div className="banner info">
        <ImageIcon size={18} />
        <span>Multimodal AI Vision Active: Gemini & ChatGPT directly parse uploaded image pixels to verify curl patterns, hairline integrity, and color banding in Screen 07. Photos are only sent if the client agrees.</span>
      </div>
      <div className="row between"><Label>Diagnostic & inspiration photos</Label><Pill tone="neutral">{uploadedImageCount(s)}/3 Uploaded</Pill></div>
      <div className="stack">
        {SLOTS.map((slot) => (
          <PhotoSlot key={slot.key} slot={slot} photo={s[slot.key]} onSet={(p) => set((x) => ({ ...x, [slot.key]: p }))} />
        ))}
      </div>
      <InspirationRefsCard s={s} set={set} />

      <div><Label>How is the inspiration photo finished?</Label>
        <p className="small muted" style={{ marginBottom: 8 }}>A heat-styled photo looks more polished than the same cut air-dried at home.</p>
        <OneOf label="How the inspiration photo is finished" options={withChosen(o.labels('inspiration.finish'), s.inspirationFinish)} value={s.inspirationFinish}
          onChange={(x) => set((p) => ({ ...p, inspirationFinish: x }))} /></div>

      <div><Label>Features I love in this look</Label>
        <ManyOf label="Loved features" variant="love" options={[...likes, ...customLikes]} values={s.likedFeatures}
          onToggle={(x) => set((p) => ({ ...p, likedFeatures: toggle(p.likedFeatures, x) }))} /></div>
      <div><Label danger>Features I dislike or want to avoid</Label>
        <ManyOf label="Avoided features" variant="avoid" options={[...dislikes, ...customDislikes]} values={s.dislikedFeatures}
          onToggle={(x) => set((p) => ({ ...p, dislikedFeatures: toggle(p.dislikedFeatures, x) }))} /></div>

      <div className="card">
        <div className="row between wrap"><label className="cs-label" htmlFor="tag" style={{ margin: 0 }}>Add custom feature annotation</label><span className="tiny muted">Tap Love or Avoid</span></div>
        <div className="row wrap" style={{ marginTop: 8 }}>
          <input id="tag" className="input grow" style={{ minWidth: 180 }} value={tag} onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(true); } }} placeholder="e.g., Subtle dimension, No bleach" />
          <button className="btn btn-ghost btn-sm" onClick={() => addTag(true)}><ThumbsUp size={14} /> + Love</button>
          <button className="btn btn-ghost btn-sm" onClick={() => addTag(false)}><ThumbsDown size={14} /> + Avoid</button>
        </div>
        {(customLikes.length > 0 || customDislikes.length > 0) && (
          <div style={{ marginTop: 12 }}>
            <p className="cs-label">Active custom annotations</p>
            <div className="cs-tags">
              {customLikes.map((t) => (
                <span key={`l-${t}`} className="cs-tag" style={{ color: 'var(--ok-text)', background: 'var(--ok-bg)' }}>
                  <ThumbsUp size={12} /> {t}
                  <button className="btn-text" aria-label={`Remove ${t}`} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'inherit' }}
                    onClick={() => set((p) => ({ ...p, likedFeatures: p.likedFeatures.filter((x) => x !== t) }))}><X size={14} /></button>
                </span>
              ))}
              {customDislikes.map((t) => (
                <span key={`d-${t}`} className="cs-tag" style={{ color: 'var(--danger-text)', background: 'var(--danger-bg)' }}>
                  <ThumbsDown size={12} /> {t}
                  <button aria-label={`Remove ${t}`} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'inherit' }}
                    onClick={() => set((p) => ({ ...p, dislikedFeatures: p.dislikedFeatures.filter((x) => x !== t) }))}><X size={14} /></button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <NextBar onBack={back} onNext={next} label="Next: Lifestyle Habits" />
    </div>
  );
}

function PhotoSlot({ slot, photo, onSet }: { slot: (typeof SLOTS)[number]; photo: Photo | null; onSet: (p: Photo | null) => void }) {
  const toast = useToast();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // A photo the check could not fix: the stylist chooses Retake or Use anyway.
  const [doubt, setDoubt] = useState<{ check: PhotoCheck; name: string; from: 'camera' | 'gallery' } | null>(null);
  // The last automatic light fix, so it can be undone.
  const [fixed, setFixed] = useState<{ check: PhotoCheck; name: string } | null>(null);
  async function pick(f: File | undefined, from: 'camera' | 'gallery') {
    if (!f) return;
    setBusy(true);
    try {
      const check = await checkPhoto(f);
      if (check.problems.length) setDoubt({ check, name: f.name, from });
      else use(check, f.name, false);
    } catch (e) {
      toast(`Failed to load image: ${errorText(e)}`, true);
    } finally {
      setBusy(false);
    }
  }
  function use(check: PhotoCheck, name: string, kept: boolean) {
    onSet({ base64: check.base64, name: describedName(name, check.fixes, kept ? check.problems : []) });
    setFixed(check.fixes.length ? { check, name } : null);
    setDoubt(null);
  }
  function retake() {
    const from = doubt?.from;
    setDoubt(null);
    (from === 'camera' ? camera : gallery).current?.click();
  }
  const keptDespite = !!photo?.name.includes('stylist kept it although');
  const showFix = fixed && photo?.base64 === fixed.check.base64 ? fixed : null;
  return (
    <div className="card tight cs-photo">
      <div className="img">
        {photo ? <img src={jpegSrc(photo.base64)} alt={slot.title} /> : <Camera size={26} aria-hidden="true" />}
      </div>
      <div style={{ minWidth: 0 }}>
        <p className="bold">{photo ? slot.title : slot.empty}</p>
        <p className="small muted ellipsis">{photo ? photo.name || 'Photo attached' : slot.hint}</p>
        {photo && (keptDespite ? <Pill tone="warn">Check photo</Pill> : <Pill tone="ok">Ready</Pill>)}
        {showFix && (
          <p className="tiny muted" style={{ marginTop: 6 }}>
            {showFix.check.fixes.map((f) => FIX_WORD[f]).join(', ').replace(/^./, (c) => c.toUpperCase())} automatically, colours unchanged.{' '}
            <button className="btn-text tiny" style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline', color: 'inherit' }}
              onClick={() => { onSet({ base64: showFix.check.originalBase64, name: showFix.name }); setFixed(null); }}>Undo</button>
          </p>
        )}
        <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => camera.current?.click()} aria-label={`${slot.dialog}: take photo with camera`}>
            <Camera size={14} /> {photo ? 'Retake' : 'Take photo'}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => gallery.current?.click()} aria-label={`${slot.dialog}: choose from photo gallery`}>
            {photo ? <RefreshCw size={14} /> : <ImageIcon size={14} />} {photo ? 'Change' : 'Choose photo'}
          </button>
          {photo && (
            <button className="btn btn-danger-text btn-sm" onClick={() => onSet(null)} aria-label="Remove photo"><Trash2 size={14} /></button>
          )}
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0], 'camera'); e.target.value = ''; }} />
        <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0], 'gallery'); e.target.value = ''; }} />
        <Modal open={!!doubt} onClose={() => setDoubt(null)} title="Retake this photo?"
          actions={doubt && (
            <>
              <button className="btn btn-ghost" onClick={() => use(doubt.check, doubt.name, true)}>Use anyway</button>
              <button className="btn btn-primary" onClick={retake}><Camera size={16} /> Retake</button>
            </>
          )}>
          {doubt && (
            <div className="stack" style={{ gap: 10 }}>
              <img src={jpegSrc(doubt.check.base64)} alt="The photo you picked" style={{ width: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 12, background: 'var(--warm)' }} />
              <p className="small">The AI may read this photo wrongly:</p>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                {doubt.check.problems.map((x) => <li key={x}>{PROBLEM_TEXT[x]}</li>)}
              </ul>
              {doubt.check.fixes.length > 0 && <p className="tiny muted">We already brightened it; the rest can't be fixed automatically.</p>}
              <p className="tiny muted">If you use it anyway, the AI is told about the problem and will ask you to confirm in person.</p>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ 04

export function Step04({ s, set, next, back }: StepProps) {
  const men = isMen(s);
  const f = <K extends keyof ConsultState>(k: K) => (v: ConsultState[K]) => set((p) => ({ ...p, [k]: v }));
  const o = useConsultOptions();
  const beardRoutine = withChosen(o.labels('lifestyle.men.beardRoutine'), s.beardStyle, o.labels('vision.beards'));
  return (
    <div className="cs-step">
      <StepHead badge="Screen 04 • Lifestyle reality check" title={men ? "Men's Real-Life Grooming Routine" : 'Your Hair in Real Life'}
        sub={men ? 'Calibrates haircut, fade longevity, and beard upkeep against gym sweat, caps, and styling habits.' : 'Prevent post-salon frustration by grounding haircuts and color in your actual daily routine.'} />
      <div className="card">
        <div className="row between wrap">
          <label className="cs-label" htmlFor="sm" style={{ margin: 0 }}>{men ? 'Daily grooming time' : 'Daily morning styling time'}</label>
          <Pill tone="dark">{s.stylingMinutes} mins/day</Pill>
        </div>
        <Range id="sm" label="Daily styling minutes" value={Math.min(men ? 25 : 45, Math.max(men ? 2 : 5, s.stylingMinutes))} min={men ? 2 : 5} max={men ? 25 : 45} step={men ? 1 : 5}
          onChange={(v) => f('stylingMinutes')(v)} left={men ? '2 mins (Quick Wash & Go)' : '5 mins (Wash & Go)'} right={men ? '25 mins (Detailed Beard & Hair)' : '45 mins (Blowout & Iron)'} />
      </div>
      {men ? (
        <>
          <div><Label>Hair length profile</Label><OneOf label="Hair length" options={withChosen(o.labels('lifestyle.men.hairLength'), s.menHairLength)} value={s.menHairLength} onChange={f('menHairLength')} /></div>
          {s.menHairLength === MAN_BUN && (
            <div className="card warm">
              <Label>Man bun & top knot preferences</Label>
              <p className="small muted" style={{ marginBottom: 8 }}>How often do you tie up into a man bun?</p>
              <OneOf label="Man bun frequency" options={withChosen(o.labels('lifestyle.men.manBunFrequency'), s.ponytailFrequency)} value={s.ponytailFrequency} onChange={f('ponytailFrequency')} />
              <div className="row between" style={{ marginTop: 12 }}>
                <div><p className="bold small">Must front perimeter reach the man bun cleanly?</p><p className="tiny muted">Stylist will preserve top length rather than trimming front short</p></div>
                <Switch label="Front must reach the man bun" checked={s.frontMustReachPonytail} onChange={f('frontMustReachPonytail')} />
              </div>
            </div>
          )}
          <div><Label>Shampoo & scalp wash frequency</Label><OneOf label="Wash frequency" options={withChosen(o.labels('lifestyle.men.washFrequency'), s.menWashFrequency)} value={s.menWashFrequency} onChange={f('menWashFrequency')} /></div>
          <div><Label>Workout & scalp sweat frequency</Label><OneOf label="Sweat frequency" options={withChosen(o.labels('lifestyle.men.sweatFrequency'), s.workoutSweatFrequency)} value={s.workoutSweatFrequency} onChange={f('workoutSweatFrequency')} /></div>
          <div><Label>Helmet, hardhat or cap wear</Label>
            <p className="small muted" style={{ marginBottom: 8 }}>Important: Crown and temple friction affects fade longevity and causes sweat buildup.</p>
            <OneOf label="Cap or helmet" options={withChosen(o.labels('lifestyle.men.capHelmet'), s.capHelmetUsage)} value={s.capHelmetUsage} onChange={f('capHelmetUsage')} /></div>
          <div><Label>Daily styling product preferred</Label><OneOf label="Styling product" options={withChosen(o.labels('lifestyle.men.stylingProduct'), s.groomingProduct)} value={s.groomingProduct} onChange={f('groomingProduct')} /></div>
          <div><Label>Beard & shave routine</Label><OneOf label="Beard routine" options={beardRoutine} value={s.beardStyle} onChange={f('beardStyle')} /></div>
        </>
      ) : (
        <>
          <div><Label>Ponytail & tie frequency</Label><OneOf label="Ponytail frequency" options={withChosen(o.labels('lifestyle.women.ponytailFrequency'), s.ponytailFrequency)} value={s.ponytailFrequency} onChange={f('ponytailFrequency')} /></div>
          <div><Label>Ponytail height</Label><OneOf label="Ponytail height" options={withChosen(o.labels('lifestyle.women.ponytailHeight'), s.ponytailHeight)} value={s.ponytailHeight} onChange={f('ponytailHeight')} /></div>
          <div className={`card ${s.frontMustReachPonytail ? 'warm' : ''}`}>
            <div className="row between">
              <div>
                <p className="bold">Must front pieces reach the hair tie?</p>
                <p className="small muted">{s.frontMustReachPonytail
                  ? 'Active: Stylist guarantees framing layers stay long enough to pull back cleanly.'
                  : 'Inactive: Stylist can design shorter cheekbone layers and face-framing fringe.'}</p>
              </div>
              <Switch label="Front pieces must reach the hair tie" checked={s.frontMustReachPonytail} onChange={f('frontMustReachPonytail')} />
            </div>
          </div>
          <div><Label>Heat tool frequency</Label><OneOf label="Heat tools" options={withChosen(o.labels('lifestyle.women.heatTools'), s.heatToolUsage)} value={s.heatToolUsage} onChange={f('heatToolUsage')} /></div>
          <div><Label>Hair wash cadence</Label><OneOf label="Wash cadence" options={withChosen(o.labels('lifestyle.women.washCadence'), s.womenWashFrequency)} value={s.womenWashFrequency} onChange={f('womenWashFrequency')} /></div>
        </>
      )}
      <NextBar onBack={back} onNext={next} label="Next: Hair History" />
    </div>
  );
}

// ------------------------------------------------------------------ 05

const riskTone = (r?: string | null) => (r === 'Critical' || r === 'High' ? 'danger' : r === 'Medium' ? 'warn' : r === 'Low' ? 'info' : 'ok') as 'danger' | 'warn' | 'info' | 'ok';

export function Step05({ s, set, next, back }: StepProps) {
  const list = useConsultOptions().items('history.treatments');
  // Earlier answers that are no longer in the list still show (without a risk level).
  const treatments: OptionItem[] = [...list, ...s.chemicalHistory.filter((h) => h && !list.some((t) => t.label === h)).map((label) => ({ label }))];
  return (
    <div className="cs-step">
      <StepHead badge="Screen 05 • Chemical timeline" title="Hair History Timeline" sub="Disclose past chemical treatments to ensure safe formulation and prevent structural breakage." />
      <div className="cs-options" role="group" aria-label="Chemical history">
        {treatments.map((t) => {
          const on = s.chemicalHistory.includes(t.label);
          const tone = riskTone(t.risk);
          return (
            <button key={t.label} type="button" className={`cs-option cs-risk ${tone}`} aria-pressed={on} onClick={() => set((p) => ({ ...p, chemicalHistory: toggle(p.chemicalHistory, t.label) }))}>
              {on ? <CheckCircle2 size={20} color="var(--bronze)" /> : <Circle size={20} color="var(--soft)" />}
              <div className="grow">
                <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
                  <p className="bold" style={{ minWidth: 0 }}>{t.label}</p>
                  {t.risk && <Pill tone={tone}>{t.risk.toUpperCase()}</Pill>}
                </div>
                {t.desc && <p className="small muted">{t.desc}</p>}
              </div>
            </button>
          );
        })}
      </div>
      <NextBar onBack={back} onNext={next} label="Next: Stylist Pro Assessment" />
    </div>
  );
}

// ------------------------------------------------------------------ 06

export function Step06({ s, set, next, back }: StepProps) {
  const danger = s.elasticityScore <= 2;
  const opt = useConsultOptions();
  // Porosity and density keep only the first word ("High", "Fine"): the safety rules read that.
  const radio = (list: string[], value: string, key: 'porosity' | 'density', label: string) => {
    const opts = value && !list.some((x) => x.split(' ')[0].toLowerCase() === value.toLowerCase()) ? [...list, value] : list;
    return (
    <div className="cs-options" role="radiogroup" aria-label={label}>
      {opts.map((o) => {
        const raw = o.split(' ')[0];
        const on = value.toLowerCase() === raw.toLowerCase();
        return (
          <button key={o} type="button" role="radio" aria-checked={on} className="cs-option" onClick={() => set((p) => ({ ...p, [key]: on ? '' : raw }))}>
            {on ? <CheckCircle2 size={20} color="var(--bronze)" /> : <Circle size={20} color="var(--soft)" />}
            <span>{o}</span>
          </button>
        );
      })}
    </div>
    );
  };
  return (
    <div className="cs-step">
      <StepHead badge="Screen 06 • Professional diagnosis (hands-on)" title="Tactile Physical Assessment"
        sub="Stylist diagnostic findings: feel strand tensile spring, cuticle porosity, and scalp condition." />
      <div className="card">
        <div className="row between wrap">
          <label className="cs-label" htmlFor="el" style={{ margin: 0 }}>Strand elasticity pull test</label>
          <Pill tone={danger ? 'danger' : 'ok'}>{danger ? `Level ${s.elasticityScore} • High Risk` : `Level ${s.elasticityScore} • Spring`}</Pill>
        </div>
        <Range id="el" label="Elasticity level" value={s.elasticityScore} min={1} max={5} step={1} onChange={(v) => set((p) => ({ ...p, elasticityScore: v }))} left="1: Snaps" right="5: Rebound" />
        <p className="tiny muted" style={{ textAlign: 'center' }}>3: Moderate</p>
      </div>
      <div><Label>Cuticle porosity</Label>{radio(opt.labels('assessment.porosity'), s.porosity, 'porosity', 'Cuticle porosity')}</div>
      <div><Label>Hair strand density</Label>{radio(opt.labels('assessment.density'), s.density, 'density', 'Hair density')}</div>
      <div><Label>Scalp health</Label>
        <OneOf label="Scalp health" options={withChosen(opt.labels('assessment.scalp'), s.scalpHealth)} value={s.scalpHealth} onChange={(v) => set((p) => ({ ...p, scalpHealth: v }))} /></div>
      <div className="card">
        <div className="row between wrap">
          <label className="cs-label" htmlFor="lvl" style={{ margin: 0 }}>Natural base level</label>
          <Pill tone="dark">Level {s.currentLevel}</Pill>
        </div>
        <Range id="lvl" label="Natural base level" value={s.currentLevel} min={1} max={10} step={1} onChange={(v) => set((p) => ({ ...p, currentLevel: v }))} left="Lvl 1 (Black)" right="Lvl 10 (Plat)" />
        <p className="tiny muted" style={{ textAlign: 'center' }}>Lvl 5 (Brown)</p>
      </div>
      <AllergyForm s={s} set={set} />
      <TextureForm s={s} set={set} />
      <RollerSetForm s={s} set={set} />
      <ColorPlanForm s={s} set={set} />
      {colorPlanned(s) && <TestPieceForm s={s} set={set} />}
      <Field label="Stylist chemical formula & technique notes" htmlFor="fn">
        <textarea id="fn" className="textarea" rows={3} value={s.stylistFormulaNotes} onChange={(e) => set((p) => ({ ...p, stylistFormulaNotes: e.target.value }))}
          placeholder="e.g., Wella Blondor 20 Vol (1:2) + Wellaplex. Toning: Color Touch 8/73." />
      </Field>
      <NextBar onBack={back} onNext={next} label="Run AI Clarity Analysis" />
    </div>
  );
}

// ------------------------------------------------------------------ allergies & patch test (06)

const ALLERGY_CHOICES: [Exclude<AllergyStatus, ''>, string][] = [['NONE', 'No'], ['YES', 'Yes'], ['UNSURE', 'Not sure']];
const PATCH_CHOICES: [Exclude<PatchTest, ''>, string][] = [['CLEAR', 'Clear'], ['REACTION', 'Reaction'], ['NOT_DONE', 'Not done']];

function AllergyForm({ s, set }: { s: ConsultState; set: Updater }) {
  const chemical = chemicalService(s);
  const risk = allergyConflicts(s)[0];
  return (
    <div className="card" id="allergy-card">
      <div className="row between wrap">
        <Label>Allergies & skin safety</Label>
        {risk && <Pill tone={risk.severity === 'Critical' ? 'danger' : 'warn'}><ShieldAlert size={13} aria-hidden="true" /> {risk.severity}</Pill>}
      </div>
      <div className="stack" style={{ marginTop: 8 }}>
        <div>
          <p className="small bold" style={{ marginBottom: 6 }} id="al-q">Has the client ever had an allergy or reaction to hair color, bleach, perm or other hair products?</p>
          <div className="chips" role="radiogroup" aria-labelledby="al-q">
            {ALLERGY_CHOICES.map(([v, l]) => (
              <button key={v} type="button" role="radio" className="chip" aria-checked={s.allergyStatus === v} aria-pressed={s.allergyStatus === v}
                onClick={() => set((p) => ({ ...p, allergyStatus: p.allergyStatus === v ? '' : v }))}>{l}</button>
            ))}
          </div>
        </div>
        {(s.allergyStatus === 'YES' || s.allergyStatus === 'UNSURE') && (
          <Field label="What happened, and to which product?" htmlFor="al-notes">
            <textarea id="al-notes" className="textarea" rows={2} value={s.allergyNotes}
              placeholder="e.g., Itchy, swollen scalp after a dark box dye two years ago."
              onChange={(e) => set((p) => ({ ...p, allergyNotes: e.target.value }))} />
          </Field>
        )}
        {chemical && (
          <div>
            <p className="small bold" style={{ marginBottom: 6 }} id="pt-q">Patch test (skin allergy test, 48 hours before)</p>
            <div className="chips" role="radiogroup" aria-labelledby="pt-q">
              {PATCH_CHOICES.map(([v, l]) => (
                <button key={v} type="button" role="radio" className="chip" aria-checked={s.patchTest === v} aria-pressed={s.patchTest === v}
                  onClick={() => set((p) => ({ ...p, patchTest: p.patchTest === v ? '' : v }))}>{l}</button>
              ))}
            </div>
          </div>
        )}
        {risk && <p className="small" style={{ color: risk.severity === 'Critical' ? 'var(--danger-text)' : 'var(--warn-text)' }}>{risk.title}: {risk.action}</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ men's cut details (02), texture and roller set (06)

function MenCutForm({ s, set }: { s: ConsultState; set: Updater }) {
  const o = useConsultOptions();
  const m = s.menCutDetails;
  const put = (patch: Partial<MenCutDetails>) => set((p) => ({ ...p, menCutDetails: { ...p.menCutDetails, ...patch } }));
  const guards = o.labels('men.guards');
  const guard = (key: 'guardSides' | 'guardBack' | 'guardTop', label: string) => (
    <Field label={label} htmlFor={`mc-${key}`}>
      <select id={`mc-${key}`} className="select" value={m[key]} onChange={(e) => put({ [key]: e.target.value } as Partial<MenCutDetails>)}>
        <option value="">Not set</option>
        {withChosen(guards, m[key]).map((g) => <option key={g} value={g}>{g}</option>)}
      </select>
    </Field>
  );
  return (
    <div className="card">
      <Label>Haircut details</Label>
      <p className="small muted" style={{ marginBottom: 10 }}>Clipper guards, fade and neckline. The client sees these as "Your cut" on the summary.</p>
      <div className="stack">
        <div className="cs-grid3">
          {guard('guardSides', 'Guard on the sides')}
          {guard('guardBack', 'Guard on the back')}
          {guard('guardTop', 'Guard on top')}
        </div>
        <div><p className="small bold" style={{ marginBottom: 6 }}>Fade height</p>
          <OneOf label="Fade height" options={withChosen(o.labels('men.fadeHeight'), m.fadeHeight)} value={m.fadeHeight} onChange={(v) => put({ fadeHeight: v })} /></div>
        <div><p className="small bold" style={{ marginBottom: 6 }}>Where the fade starts</p>
          <OneOf label="Where the fade starts" options={withChosen(o.labels('men.fadeStart'), m.fadeStart)} value={m.fadeStart} onChange={(v) => put({ fadeStart: v })} /></div>
        <div><p className="small bold" style={{ marginBottom: 6 }}>Neckline</p>
          <OneOf label="Neckline" options={withChosen(o.labels('men.neckline'), m.neckline)} value={m.neckline} onChange={(v) => put({ neckline: v })} /></div>
        <Field label="Length on top (inches)" htmlFor="mc-top">
          <input id="mc-top" className="input" type="number" inputMode="decimal" min={0} max={24} step={0.25} style={{ maxWidth: 160 }}
            value={m.topLengthInches ?? ''} placeholder="e.g., 2"
            onChange={(e) => {
              const v = e.target.value.trim();
              const n = Number(v);
              put({ topLengthInches: v === '' || !Number.isFinite(n) ? null : Math.min(24, Math.max(0, n)) });
            }} />
        </Field>
        <Field label="Cut notes" htmlFor="mc-notes">
          <textarea id="mc-notes" className="textarea" rows={2} value={m.notes} onChange={(e) => put({ notes: e.target.value })}
            placeholder="e.g., Keep the part line, square off the sideburns" />
        </Field>
      </div>
    </div>
  );
}

function TextureForm({ s, set }: { s: ConsultState; set: Updater }) {
  const o = useConsultOptions();
  const t = s.textureProfile;
  const put = (patch: Partial<TextureProfile>) => set((p) => ({ ...p, textureProfile: { ...p.textureProfile, ...patch } }));
  return (
    <div className="card">
      <Label>Texture & damage</Label>
      <div className="stack">
        <div><p className="small bold" style={{ marginBottom: 6 }}>Natural texture</p>
          <OneOf label="Natural texture" options={withChosen(o.labels('texture.curlPattern'), t.curlPattern)} value={t.curlPattern} onChange={(v) => put({ curlPattern: v })} /></div>
        <div><p className="small bold" style={{ marginBottom: 6 }}>Current damage</p>
          <OneOf label="Current damage" options={withChosen(o.labels('texture.damage'), t.damageLevel)} value={t.damageLevel} onChange={(v) => put({ damageLevel: v })} /></div>
        <div><p className="small bold" style={{ marginBottom: 6 }}>Heat use</p>
          <OneOf label="Heat use" options={withChosen(o.labels('texture.heatHistory'), t.heatHistory)} value={t.heatHistory} onChange={(v) => put({ heatHistory: v })} /></div>
        {heatOnDamagedHair(s) && (
          <div className="banner warn" role="note"><BadgeCheck size={18} aria-hidden="true" /><span><b>Recommended: wet set instead of heat.</b> The hair is damaged and heat is planned or used often.</span></div>
        )}
      </div>
    </div>
  );
}

function RollerSetForm({ s, set }: { s: ConsultState; set: Updater }) {
  const on = rollerSetPlanned(s);
  const auto = rollerSetAuto(s);
  return (
    <div className={`card ${on ? 'warm' : ''}`}>
      <div className="row between">
        <div style={{ minWidth: 0 }}>
          <p className="bold">Roller set</p>
          <p className="small muted">{on
            ? auto && s.rollerSetSwitch == null ? 'On because of the service or the wet-set recommendation.' : 'Planned for today.'
            : 'Switch on for a roller set or wet set.'}</p>
        </div>
        <Switch label="Roller set planned" checked={on} onChange={(v) => set((p) => ({ ...p, rollerSetSwitch: v }))} />
      </div>
      {on && (
        <div className="stack" style={{ marginTop: 12 }}>
          <div>
            <p className="small bold" style={{ marginBottom: 6 }} id="foam-l">Setting foam</p>
            <div className="chips" role="radiogroup" aria-labelledby="foam-l">
              {([['YES', 'Client agrees'], ['NO', 'Client declines']] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" className="chip" aria-checked={s.rollerFoam === v} aria-pressed={s.rollerFoam === v}
                  onClick={() => set((p) => ({ ...p, rollerFoam: p.rollerFoam === v ? null : v, rollerClientAgreed: false }))}>{l}</button>
              ))}
            </div>
          </div>
          <Field label="Expectations we discussed" htmlFor="rs-exp" hint="Plain words the client will read on the summary.">
            <textarea id="rs-exp" className="textarea" rows={3} value={s.rollerExpectations}
              onChange={(e) => set((p) => ({ ...p, rollerExpectations: e.target.value }))} />
          </Field>
          {s.rollerExpectations.trim() !== ROLLER_EXPECTATIONS && (
            <button type="button" className="btn btn-text btn-sm" style={{ justifySelf: 'start' }}
              onClick={() => set((p) => ({ ...p, rollerExpectations: ROLLER_EXPECTATIONS }))}>Use the standard wording</button>
          )}
          {s.rollerFoam === 'NO' && (
            <div className="banner info" role="note">
              <span><b>Client statement:</b> “{FOAM_DECLINED_STATEMENT}” The client ticks this on the confidence check.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ color plan: zones 1-3 and the test piece (06)

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const COLOR_LINE_CATEGORIES = ['COLOR', 'LIGHTENER', 'DEVELOPER'];

/** Whole minutes 0-600 from a number box (empty = not set). */
const minutesFrom = (v: string): number | null => {
  const n = Number(v.trim());
  return v.trim() === '' || !Number.isFinite(n) ? null : Math.min(600, Math.max(0, Math.round(n)));
};

function ColorPlanForm({ s, set }: { s: ConsultState; set: Updater }) {
  const o = useConsultOptions();
  const on = colorPlanned(s);
  const auto = colorAuto(s);
  const namesKey = zoneNamesFrom(o.labels('color.zoneNames')).join('|');
  const formulaLines = useProductLines(s.salonId).filter((l) => COLOR_LINE_CATEGORIES.includes(l.category)).map(productName).filter(Boolean);
  const zones = normalizeZones(s.colorZones);
  const lift = colorLift(s);

  // Zone names follow the admin's list (the first three).
  useEffect(() => {
    if (!on) return;
    const names = namesKey.split('|');
    set((p) => {
      const cur = normalizeZones(p.colorZones);
      if (p.colorZones?.length === 3 && cur.every((z, i) => z.name === names[i])) return p;
      return { ...p, colorZones: cur.map((z, i) => ({ ...z, name: names[i] ?? z.name })) };
    });
  }, [on, namesKey, set]);

  const putZone = (zone: number, patch: Partial<ColorZone>) =>
    set((p) => ({ ...p, colorZones: normalizeZones(p.colorZones).map((z) => (z.zone === zone ? { ...z, ...patch } : z)) }));
  const copyFirst = (zone: number) => set((p) => {
    const list = normalizeZones(p.colorZones);
    const { level, condition, pastColor, formula, developer, minutes } = list[0];
    return { ...p, colorZones: list.map((z) => (z.zone === zone ? { ...z, level, condition, pastColor, formula, developer, minutes } : z)) };
  });
  const conditions = o.labels('color.condition');
  const pastColors = o.labels('color.pastColor');
  const developers = o.labels('color.developer');

  return (
    <div className={`card ${on ? 'warm' : ''}`}>
      <div className="row between">
        <div style={{ minWidth: 0 }}>
          <p className="bold">Color plan</p>
          <p className="small muted">{on
            ? auto && s.colorPlanSwitch == null ? 'On because this is a color service.' : 'Planned for today.'
            : 'Switch on to plan color zone by zone.'}</p>
        </div>
        <Switch label="Color plan" checked={on} onChange={(v) => set((p) => ({ ...p, colorPlanSwitch: v }))} />
      </div>
      {on && (
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="small muted">Plan the hair in three zones. Roots develop faster from scalp heat. Ends are the oldest and most porous.</p>
          <div>
            <div className="row between wrap">
              <label className="cs-label" htmlFor="cp-target" style={{ margin: 0 }}>Target level</label>
              <div className="row" style={{ gap: 6 }}>
                {lift != null && lift > 0 && <Pill tone={lift > 3 ? 'warn' : 'neutral'}>Lift {lift} level{lift === 1 ? '' : 's'}</Pill>}
                <Pill tone="dark">{s.colorTargetLevel != null ? `Level ${s.colorTargetLevel}` : 'Not set'}</Pill>
              </div>
            </div>
            <Range id="cp-target" label="Target level" value={s.colorTargetLevel ?? s.currentLevel} min={1} max={10} step={1}
              onChange={(v) => set((p) => ({ ...p, colorTargetLevel: v }))} left="Lvl 1 (Black)" right="Lvl 10 (Lightest blonde)" />
            {s.colorTargetLevel == null && (
              <button type="button" className="btn btn-text btn-sm" onClick={() => set((p) => ({ ...p, colorTargetLevel: p.currentLevel }))}>
                Set to level {s.currentLevel}
              </button>
            )}
          </div>

          {zones.map((z) => (
            <section key={z.zone} className="cs-zone" aria-labelledby={`cz-${z.zone}-h`}>
              <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
                <h3 className="bold" id={`cz-${z.zone}-h`} style={{ fontSize: 15, minWidth: 0 }}>{z.name}</h3>
                {z.zone > 1 && (
                  <button type="button" className="btn btn-text btn-sm" onClick={() => copyFirst(z.zone)} aria-label={`${z.name}: same as Zone 1`}>
                    <Copy size={14} aria-hidden="true" /> Same as Zone 1
                  </button>
                )}
              </div>
              <div className="cs-grid3">
                <Field label="Current level" htmlFor={`cz-${z.zone}-lvl`}>
                  <select id={`cz-${z.zone}-lvl`} className="select" value={z.level ?? ''}
                    onChange={(e) => putZone(z.zone, { level: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Not set</option>
                    {LEVELS.map((l) => <option key={l} value={l}>Level {l}</option>)}
                  </select>
                </Field>
                <Field label="Developer" htmlFor={`cz-${z.zone}-dev`}>
                  <select id={`cz-${z.zone}-dev`} className="select" value={z.developer} onChange={(e) => putZone(z.zone, { developer: e.target.value })}>
                    <option value="">Not set</option>
                    {withChosen(developers, z.developer).map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </Field>
                <Field label="Processing (min)" htmlFor={`cz-${z.zone}-min`}>
                  <input id={`cz-${z.zone}-min`} className="input" type="number" inputMode="numeric" min={0} max={600} step={1} placeholder="e.g., 30"
                    value={z.minutes ?? ''} onChange={(e) => putZone(z.zone, { minutes: minutesFrom(e.target.value) })} />
                </Field>
              </div>
              <div><p className="small bold" style={{ marginBottom: 6 }}>Condition</p>
                <OneOf label={`${z.name}: condition`} options={withChosen(conditions, z.condition)} value={z.condition} onChange={(v) => putZone(z.zone, { condition: v })} /></div>
              <div><p className="small bold" style={{ marginBottom: 6 }}>Past color</p>
                <OneOf label={`${z.name}: past color`} options={withChosen(pastColors, z.pastColor)} value={z.pastColor} onChange={(v) => putZone(z.zone, { pastColor: v })} /></div>
              <Field label="Formula" htmlFor={`cz-${z.zone}-f`} hint={formulaLines.length ? "Suggestions are the salon's color, lightener and developer lines." : undefined}>
                <input id={`cz-${z.zone}-f`} className="input" value={z.formula} list={formulaLines.length ? 'cz-lines' : undefined}
                  onChange={(e) => putZone(z.zone, { formula: e.target.value })} placeholder="e.g., 7N + 7G (1:1)" autoComplete="off" />
              </Field>
            </section>
          ))}
          {formulaLines.length > 0 && <datalist id="cz-lines">{formulaLines.map((x) => <option key={x} value={x} />)}</datalist>}
          <HairIntegrityPanel s={s} set={set} />

          <div><p className="small bold" style={{ marginBottom: 6 }}>Application order</p>
            <OneOf label="Application order" options={withChosen(o.labels('color.applicationOrder'), s.applicationOrder)} value={s.applicationOrder}
              onChange={(v) => set((p) => ({ ...p, applicationOrder: v }))} /></div>
        </div>
      )}
    </div>
  );
}

/** Over-processed or fragile zones: what to look for, safer options, and the stylist's tick (signing waits for it). */
function HairIntegrityPanel({ s, set }: { s: ConsultState; set: Updater }) {
  const h = hairIntegrityOf(s);
  if (!h) return null;
  const [lead, rest] = HAIR_INTEGRITY_SIGNS.split(': ');
  const signs = rest.replace(/\.$/, '').split('; ');
  return (
    <section className="cs-integrity" id="hair-integrity" aria-labelledby="hi-h">
      <p className="bold row" style={{ gap: 8 }} id="hi-h"><ShieldAlert size={18} aria-hidden="true" /> Hair integrity warning</p>
      <div className="stack" style={{ gap: 6 }}>
        {h.fragile.length > 0 && (
          <p className="small"><b>{zonesText(h.fragile)}: fragile (breakage risk).</b> {HAIR_INTEGRITY_FRAGILE_ACTION}</p>
        )}
        {h.overProcessed.length > 0 && (
          <p className="small"><b>{zonesText(h.overProcessed)}: over-processed.</b> {HAIR_INTEGRITY_OVER_ACTION}</p>
        )}
      </div>
      <div>
        <p className="small bold">{lead}:</p>
        <ul className="cs-bullets small" aria-label={lead}>
          {signs.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </div>
      <label className="check cs-integrity-ack">
        <input type="checkbox" checked={s.hairIntegrityAck} required aria-required="true" disabled={s.isSignedAndLocked}
          onChange={(e) => set((p) => ({ ...p, hairIntegrityAck: e.target.checked }))} />
        <span>
          <span className="bold">{HAIR_INTEGRITY_ACK}</span>
          {!s.hairIntegrityAck && <span className="tiny" style={{ display: 'block', color: 'var(--danger-text)' }}>Needed before signing</span>}
        </span>
      </label>
    </section>
  );
}

function TestPieceForm({ s, set }: { s: ConsultState; set: Updater }) {
  const o = useConsultOptions();
  const tp = testPieceOf(s);
  const input: TestPieceInput = { ...emptyTestPiece(), ...(s.testPiece ?? {}) };
  const [skipping, setSkipping] = useState(!!input.skippedReason.trim());
  const put = (patch: Partial<TestPieceInput>) => set((p) => ({ ...p, testPiece: { ...emptyTestPiece(), ...(p.testPiece ?? {}), ...patch } }));
  const skipOn = tp.required && skipping;
  const missing = tp.required && !tp.result && !tp.skippedReason;
  return (
    <div className={`card ${tp.required ? 'cs-tp-need' : ''}`} id="test-piece">
      {tp.required ? (
        <>
          <p className="bold row" style={{ gap: 8 }}><AlertTriangle size={18} aria-hidden="true" /> Test piece needed</p>
          <ul className="cs-bullets small" style={{ marginTop: 6 }} aria-label="Why a test piece is needed">
            {tp.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </>
      ) : (
        <>
          <p className="bold row" style={{ gap: 8 }}><FlaskConical size={18} aria-hidden="true" /> Test piece</p>
          <p className="small muted">Not required for this plan. Record it if you do one.</p>
        </>
      )}
      <div className="stack" style={{ marginTop: 12 }}>
        {!skipOn && (
          <>
            <div className="row between">
              <p className="bold small">Test piece done</p>
              <Switch label="Test piece done" checked={input.done}
                onChange={(v) => put(v ? { done: true } : { done: false, result: '', minutes: null })} />
            </div>
            {input.done && (
              <>
                <div><p className="small bold" style={{ marginBottom: 6 }}>Result</p>
                  <OneOf label="Test piece result" options={withChosen(o.labels('color.testPieceResult'), input.result)} value={input.result}
                    onChange={(v) => put({ result: v })} /></div>
                <div className="cs-grid3">
                  <Field label="Minutes" htmlFor="tp-min">
                    <input id="tp-min" className="input" type="number" inputMode="numeric" min={0} max={600} step={1} placeholder="e.g., 20"
                      value={input.minutes ?? ''} onChange={(e) => put({ minutes: minutesFrom(e.target.value) })} />
                  </Field>
                </div>
                <Field label="Notes" htmlFor="tp-notes">
                  <textarea id="tp-notes" className="textarea" rows={2} value={input.notes} onChange={(e) => put({ notes: e.target.value })}
                    placeholder="e.g., Zone 3 lifted to level 6 in 25 minutes" />
                </Field>
              </>
            )}
          </>
        )}
        {tp.required && (skipOn ? (
          <>
            <Field label="Reason to skip the test piece (required)" htmlFor="tp-skip" error={!input.skippedReason.trim() ? 'Write why the test piece is skipped.' : null}>
              <textarea id="tp-skip" className="textarea" rows={2} value={input.skippedReason} aria-invalid={!input.skippedReason.trim() ? true : undefined}
                onChange={(e) => put({ skippedReason: e.target.value })} placeholder="e.g., Same formula tested 2 weeks ago with a good result" />
            </Field>
            <button type="button" className="btn btn-text btn-sm" style={{ justifySelf: 'start' }}
              onClick={() => { setSkipping(false); put({ skippedReason: '' }); }}>Do the test piece instead</button>
          </>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: 'start' }}
            onClick={() => { setSkipping(true); put({ done: false, result: '', minutes: null }); }}>Skip test piece</button>
        ))}
        {missing && <p className="small" role="status" style={{ color: 'var(--danger-text)' }}>Needed before signing: a result or a reason to skip.</p>}
      </div>
    </div>
  );
}
