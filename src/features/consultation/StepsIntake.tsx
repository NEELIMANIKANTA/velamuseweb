// Steps 01–06: start, vision, inspiration photos, lifestyle, hair history, hands-on assessment.
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { BadgeCheck, Camera, CheckCircle2, Circle, Image as ImageIcon, Pencil, RefreshCw, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react';
import { errorText } from '@/lib/api';
import { usd } from '@/lib/format';
import { Avatar, Field, Modal, Pill, Switch, useToast } from '@/components/ui';
import { consultApi, type Updater } from './data';
import {
  audienceMatches, displayClientName, displayClientSubtitle, effectivePrice, isMen, servicesFor, setGender, uploadedImageCount,
  type ConsultState, type Gender, type Photo, type ServiceLite,
} from './model';
import { imageToJpegBase64, jpegSrc, Label, ManyOf, NextBar, OneOf, Range, StepHead, toggle } from './parts';

export interface StepProps {
  s: ConsultState;
  set: Updater;
  next: () => void;
  back: () => void;
}

const pickService = (s: ConsultState, svc: ServiceLite): ConsultState => ({
  ...s,
  selectedServiceId: svc.id,
  serviceCategory: svc.name,
  servicePrice: effectivePrice(svc),
  estimatedDurationMinutes: svc.durationMinutes,
});

// ------------------------------------------------------------------ 01

export function Step01({ s, set, next, back }: StepProps) {
  const services = useQuery({ queryKey: ['consult', 'services', s.salonId], queryFn: () => consultApi.services(s.salonId) });
  const [editing, setEditing] = useState(false);
  const list = services.data ?? [];
  const shown = servicesFor(list, s.clientGender);
  const languages = ['English', 'Hindi', 'Spanish', 'French'];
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
              if (f.length && !f.some((svc) => svc.id === n.selectedServiceId)) n = pickService(n, f[0]);
              return n;
            })}>{g}</button>
          ))}
        </div>
      </div>

      <div>
        <div className="row between"><Label>Select service scope</Label><span className="tiny muted">{s.clientGender} Catalog</span></div>
        {services.isLoading ? (
          <div className="progress" aria-label="Loading services"><span style={{ width: '40%' }} /></div>
        ) : services.error ? (
          <p className="small muted">{errorText(services.error)}</p>
        ) : !list.length ? (
          <div className="card warm tight small">No services configured for this salon.</div>
        ) : (
          <div className="cs-options" role="radiogroup" aria-label="Service">
            {shown.map((svc) => {
              const on = s.selectedServiceId === svc.id || (s.selectedServiceId == null && s.serviceCategory === svc.name);
              return (
                <button key={svc.id} type="button" role="radio" aria-checked={on} className="cs-option" disabled={s.isSignedAndLocked}
                  onClick={() => set((x) => pickService(x, svc))}>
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
  const loves = men
    ? ['Natural hairline', 'Thick crown density', 'Beard connection', 'Natural texture/wave', 'Jawline contour']
    : ['Natural wave pattern', 'Healthy roots', 'Current length', 'Natural thickness', 'Hairline shape'];
  const vibes = men
    ? ['Sharp & Crisp', 'Executive Clean', 'Textured & Casual', 'Low Maintenance', 'Rugged & Defined', 'Modern Street']
    : ['Soft', 'Effortless', 'Polished', 'Voluminous', 'Sleek & Chic', 'Bold & Edgy'];
  const deal = men
    ? ['No high skin fades', 'No thinning on crown', 'No harsh square hairline', 'No beard length reduction', 'No greasy product finish']
    : ['No high-maintenance bleaching', 'No short choppy layers', 'No daily styling requirement', 'No thinning shears', 'No warm brassy tones'];
  const fades = ['Low Taper', 'Mid Fade', 'Skin / Bald Fade', 'Drop Fade', 'Classic Scissor Cut'];
  const beards = ['Clean Shaven', 'Heavy Stubble', 'Boxed Full Beard', 'Faded Beard', 'Goatee & Mustache', 'Beard Sculpt & Lineup'];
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
  const likes = men ? ['Clean Skin Fade', 'Textured Crop', 'Beard Blending', 'Natural Hairline', 'Matte Finish', 'Tapered Neckline'] : ['Face Framing', 'Caramel Tone', 'Soft Volume', 'Blended Roots', 'Glossy Finish', 'Curtain Fringe'];
  const dislikes = men ? ['Sharp Square Lineup', 'Thinning Crown Exposure', 'Overly High Fade', 'Patchy Cheeks', 'Greasy Finish'] : ['Ashy Grey', 'Wispy Bangs', 'Blunt Ends', 'Choppy Layers', 'High Maintenance'];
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
  async function pick(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      onSet({ base64: await imageToJpegBase64(f), name: f.name });
    } catch (e) {
      toast(`Failed to load image: ${errorText(e)}`, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card tight cs-photo">
      <div className="img">
        {photo ? <img src={jpegSrc(photo.base64)} alt={slot.title} /> : <Camera size={26} aria-hidden="true" />}
      </div>
      <div style={{ minWidth: 0 }}>
        <p className="bold">{photo ? slot.title : slot.empty}</p>
        <p className="small muted ellipsis">{photo ? photo.name || 'Photo attached' : slot.hint}</p>
        {photo && <Pill tone="ok">Ready</Pill>}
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
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ 04

export function Step04({ s, set, next, back }: StepProps) {
  const men = isMen(s);
  const f = <K extends keyof ConsultState>(k: K) => (v: ConsultState[K]) => set((p) => ({ ...p, [k]: v }));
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
          <div><Label>Hair length profile</Label><OneOf label="Hair length" options={['Short Fade / Taper', 'Medium Texture / Crop', 'Long Hair / Man Bun']} value={s.menHairLength} onChange={f('menHairLength')} /></div>
          {s.menHairLength === 'Long Hair / Man Bun' && (
            <div className="card warm">
              <Label>Man bun & top knot preferences</Label>
              <p className="small muted" style={{ marginBottom: 8 }}>How often do you tie up into a man bun?</p>
              <OneOf label="Man bun frequency" options={['Daily', 'Workouts only', 'Occasionally']} value={s.ponytailFrequency} onChange={f('ponytailFrequency')} />
              <div className="row between" style={{ marginTop: 12 }}>
                <div><p className="bold small">Must front perimeter reach the man bun cleanly?</p><p className="tiny muted">Stylist will preserve top length rather than trimming front short</p></div>
                <Switch label="Front must reach the man bun" checked={s.frontMustReachPonytail} onChange={f('frontMustReachPonytail')} />
              </div>
            </div>
          )}
          <div><Label>Shampoo & scalp wash frequency</Label><OneOf label="Wash frequency" options={['Daily Shampoo Wash', '2-3x / week (Balanced)', 'Water Only / Co-Wash']} value={s.menWashFrequency} onChange={f('menWashFrequency')} /></div>
          <div><Label>Workout & scalp sweat frequency</Label><OneOf label="Sweat frequency" options={['Daily Heavy Sweat (Gym/Run)', '2-3x / week Active', 'Light / Rare']} value={s.workoutSweatFrequency} onChange={f('workoutSweatFrequency')} /></div>
          <div><Label>Helmet, hardhat or cap wear</Label>
            <p className="small muted" style={{ marginBottom: 8 }}>Important: Crown and temple friction affects fade longevity and causes sweat buildup.</p>
            <OneOf label="Cap or helmet" options={['Daily Motorcycle / Sports Cap', 'Occasionally Outdoors', 'Never / Rare']} value={s.capHelmetUsage} onChange={f('capHelmetUsage')} /></div>
          <div><Label>Daily styling product preferred</Label><OneOf label="Styling product" options={['Matte Clay', 'Pomade / High Shine', 'Texture Paste / Powder', 'Beard Oil Only', 'No Product']} value={s.groomingProduct} onChange={f('groomingProduct')} /></div>
          <div><Label>Beard & shave routine</Label><OneOf label="Beard routine" options={['Full Beard Grooming', 'Short Stubble Care', 'Clean Shaved (Razor Care)', 'No Facial Hair']} value={s.beardStyle} onChange={f('beardStyle')} /></div>
        </>
      ) : (
        <>
          <div><Label>Ponytail & tie frequency</Label><OneOf label="Ponytail frequency" options={['Daily', '2-3x / week', 'Rarely / Special Occasions', 'Never']} value={s.ponytailFrequency} onChange={f('ponytailFrequency')} /></div>
          <div><Label>Ponytail height</Label><OneOf label="Ponytail height" options={['High Crown', 'Mid-Height', 'Low Nape']} value={s.ponytailHeight} onChange={f('ponytailHeight')} /></div>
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
          <div><Label>Heat tool frequency</Label><OneOf label="Heat tools" options={['Daily Flat Iron / Curling Wand', 'Blow Dryer 2-3x / week', 'Occasional Styling Only', 'Air Dry Only (Heat-free)']} value={s.heatToolUsage} onChange={f('heatToolUsage')} /></div>
          <div><Label>Hair wash cadence</Label><OneOf label="Wash cadence" options={['Daily Wash', 'Every 2-3 Days', 'Once Weekly']} value={s.womenWashFrequency} onChange={f('womenWashFrequency')} /></div>
        </>
      )}
      <NextBar onBack={back} onNext={next} label="Next: Hair History" />
    </div>
  );
}

// ------------------------------------------------------------------ 05

const TREATMENTS: { name: string; risk: string; desc: string }[] = [
  { name: 'Box Dark Dye (6-12 months ago)', risk: 'Critical', desc: 'Contains heavy metallic dyes; lift resistant; causes horizontal brass banding' },
  { name: 'Balayage / Bleach Highlights (Past year)', risk: 'Medium', desc: 'Pre-lightened mid-shaft and ends; requires low-developer overlapping protection' },
  { name: 'Keratin / Amino Smoothing Treatment', risk: 'Low', desc: 'Protein seal on cuticle; can resist semi-permanent gloss penetration' },
  { name: 'Henna or Herbal Plant Compound', risk: 'Critical', desc: 'Metallic salts react violently with alkaline persulfates; smoke & melting risk' },
  { name: 'Permanent Wave / Chemical Perm', risk: 'High', desc: 'Altered cystine bonds; fragile elasticity under tension or heat' },
  { name: 'Chemical Relaxer / Japanese Straightening', risk: 'Critical', desc: 'Sodium hydroxide or thioglycolate bonds; high risk of chemical shear if bleached' },
  { name: 'Virgin Hair (Zero Chemical History)', risk: 'Safe', desc: 'Intact cuticle and natural cortex; predictable lift and processing time' },
];

const riskTone = (r: string) => (r === 'Critical' || r === 'High' ? 'danger' : r === 'Medium' ? 'warn' : r === 'Low' ? 'info' : 'ok') as 'danger' | 'warn' | 'info' | 'ok';

export function Step05({ s, set, next, back }: StepProps) {
  return (
    <div className="cs-step">
      <StepHead badge="Screen 05 • Chemical timeline" title="Hair History Timeline" sub="Disclose past chemical treatments to ensure safe formulation and prevent structural breakage." />
      <div className="cs-options" role="group" aria-label="Chemical history">
        {TREATMENTS.map((t) => {
          const on = s.chemicalHistory.includes(t.name);
          const tone = riskTone(t.risk);
          return (
            <button key={t.name} type="button" className={`cs-option cs-risk ${tone}`} aria-pressed={on} onClick={() => set((p) => ({ ...p, chemicalHistory: toggle(p.chemicalHistory, t.name) }))}>
              {on ? <CheckCircle2 size={20} color="var(--bronze)" /> : <Circle size={20} color="var(--soft)" />}
              <div className="grow">
                <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
                  <p className="bold" style={{ minWidth: 0 }}>{t.name}</p>
                  <Pill tone={tone}>{t.risk.toUpperCase()}</Pill>
                </div>
                <p className="small muted">{t.desc}</p>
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
  const radio = (opts: string[], value: string, key: 'porosity' | 'density', label: string) => (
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
      <div><Label>Cuticle porosity</Label>{radio(['Low (Resistant)', 'Medium (Balanced)', 'High (Porous / Over-processed)'], s.porosity, 'porosity', 'Cuticle porosity')}</div>
      <div><Label>Hair strand density</Label>{radio(['Fine (Fragile)', 'Medium (Average)', 'Coarse (Heavy / Thick)'], s.density, 'density', 'Hair density')}</div>
      <div><Label>Scalp health</Label>
        <OneOf label="Scalp health" options={['Healthy / Normal', 'Sensitive / Reactive', 'Flaking / Dry', 'Oily']} value={s.scalpHealth} onChange={(v) => set((p) => ({ ...p, scalpHealth: v }))} /></div>
      <div className="card">
        <div className="row between wrap">
          <label className="cs-label" htmlFor="lvl" style={{ margin: 0 }}>Natural base level</label>
          <Pill tone="dark">Level {s.currentLevel}</Pill>
        </div>
        <Range id="lvl" label="Natural base level" value={s.currentLevel} min={1} max={10} step={1} onChange={(v) => set((p) => ({ ...p, currentLevel: v }))} left="Lvl 1 (Black)" right="Lvl 10 (Plat)" />
        <p className="tiny muted" style={{ textAlign: 'center' }}>Lvl 5 (Brown)</p>
      </div>
      <Field label="Stylist chemical formula & technique notes" htmlFor="fn">
        <textarea id="fn" className="textarea" rows={3} value={s.stylistFormulaNotes} onChange={(e) => set((p) => ({ ...p, stylistFormulaNotes: e.target.value }))}
          placeholder="e.g., Wella Blondor 20 Vol (1:2) + Wellaplex. Toning: Color Touch 8/73." />
      </Field>
      <NextBar onBack={back} onNext={next} label="Run AI Clarity Analysis" />
    </div>
  );
}
