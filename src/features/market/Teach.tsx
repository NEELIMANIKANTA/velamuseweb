/*
 * Teach: apply to be an educator; once approved, publish courses (steps with videos, files and notes, sent to
 * Vela Muse for review), list live classes / coaching / workshops, answer requests, set up Stripe payouts and
 * see earnings. The Admin uses the same editor for Vela Muse's own courses, which publish straight away.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, FileText, PlayCircle, Plus, Trash2, Upload, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { longDate } from '@/lib/format';
import { Banner, Card, Confirm, Empty, Field, Load, Modal, Pill, Section, Stat, Switch, useToast } from '@/components/ui';
import { uploadAcademyFile, LESSON_FILE_ACCEPT } from '../staff/academyFiles';
import { uploadVideo, sizeLabel, durationLabel } from '../staff/shared';
import {
  ACCESS, CourseGrid, Cover, EmptyIcon, LEVELS, MQK, OFFER_KINDS, OFFER_WHERE, money, statusTone, useMarketHome,
  type Access, type CourseCard, type Educator, type Level, type MarketHome, type MediaFile, type Offer, type OfferKind, type OfferRequest, type OfferWhere, type Sale, type StepFull,
} from './shared';

interface EducatorMe {
  educator: Educator | null;
  isAdmin: boolean;
  suggestedName: string;
}

export function Teach({ h }: { h: MarketHome }) {
  const q = useQuery({ queryKey: [...MQK, 'educator-me'], queryFn: () => api.get<EducatorMe>('/market/educator/me') });
  return <Load q={q}>{(d) => <TeachBody h={h} d={d} />}</Load>;
}

function TeachBody({ h, d }: { h: MarketHome; d: EducatorMe }) {
  const e = d.educator;
  const [editing, setEditing] = useState(false);
  if (d.isAdmin) {
    return (
      <div className="stack-lg">
        <p className="small muted">Vela Muse's own courses. They publish as soon as you send them; educators' courses wait for your review in Admin.</p>
        <MyCourses h={h} admin />
      </div>
    );
  }
  if (!e || e.status === 'DECLINED') {
    return (
      <div className="stack">
        {e?.status === 'DECLINED' && <Banner tone="warn">Vela Muse didn't approve your last application{e.reviewNote ? `: ${e.reviewNote}` : '.'} You can update it and apply again.</Banner>}
        <Card>
          <div className="stack">
            <div>
              <p className="bold">Teach on Vela Muse</p>
              <p className="small muted">Educators and brands publish courses here and offer live classes, coaching and workshops. Tell us about yourself; Vela Muse reviews every application.</p>
            </div>
            <ApplyForm d={d} />
          </div>
        </Card>
      </div>
    );
  }
  if (e.status === 'SUSPENDED') {
    return <Banner tone="danger">Your educator account is paused{e.reviewNote ? `: ${e.reviewNote}` : '.'} Your published courses stay in the Marketplace. Please contact Vela Muse.</Banner>;
  }
  if (e.status === 'APPLIED') {
    return (
      <div className="stack">
        <Banner tone="info">Thanks for applying. Vela Muse is reviewing your application and will let you know.</Banner>
        <Card><ApplyForm d={d} /></Card>
      </div>
    );
  }
  return (
    <div className="stack-lg">
      <div className="row" style={{ gap: 10 }}>
        <Pill tone="ok">Approved educator</Pill>
        <span className="small muted grow">{e.displayName}</span>
        <Link to={`/app/marketplace/educators/${e.id}`} className="btn btn-text btn-sm"><Eye size={15} aria-hidden="true" /> Your public page</Link>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit profile</button>
      </div>
      <Payouts />
      <MyCourses h={h} />
      <MyServices />
      <Requests />
      <Earnings />
      {editing && (
        <Modal open onClose={() => setEditing(false)} title="Your educator profile" actions={<button className="btn btn-ghost" onClick={() => setEditing(false)}>Close</button>}>
          <ApplyForm d={d} onSaved={() => setEditing(false)} />
        </Modal>
      )}
    </div>
  );
}

function ApplyForm({ d, onSaved }: { d: EducatorMe; onSaved?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const e = d.educator;
  const [name, setName] = useState(e?.displayName ?? d.suggestedName ?? '');
  const [headline, setHeadline] = useState(e?.headline ?? '');
  const [bio, setBio] = useState(e?.bio ?? '');
  const [spec, setSpec] = useState(e?.specialties ?? '');
  const [web, setWeb] = useState(e?.website ?? '');
  const save = useMutation({
    mutationFn: () => api.post<{ message: string }>('/market/educator/apply', { displayName: name.trim(), headline: headline.trim(), bio: bio.trim(), specialties: spec.trim(), website: web.trim() || null }),
    onSuccess: (r) => { toast(r.message); qc.invalidateQueries({ queryKey: MQK }); onSaved?.(); },
    onError: (x) => toast(errorText(x), true),
  });
  const first = !e || e.status === 'DECLINED';
  return (
    <div className="stack">
      <Field label="Name people will see" htmlFor="ap-name" hint="Your name, or your brand or academy's name.">
        <input id="ap-name" className="input" value={name} onChange={(x) => setName(x.target.value)} />
      </Field>
      <Field label="Headline" htmlFor="ap-head" hint="One line, for example: Precision cutting educator, 15 years behind the chair">
        <input id="ap-head" className="input" value={headline} onChange={(x) => setHeadline(x.target.value)} />
      </Field>
      <Field label="About you" htmlFor="ap-bio">
        <textarea id="ap-bio" className="textarea" value={bio} onChange={(x) => setBio(x.target.value)} placeholder="Your experience, what you teach, certifications" />
      </Field>
      <Field label="Specialties" htmlFor="ap-spec">
        <input id="ap-spec" className="input" value={spec} onChange={(x) => setSpec(x.target.value)} placeholder="Balayage, men's cuts, extensions" />
      </Field>
      <Field label="Website or social page (optional)" htmlFor="ap-web">
        <input id="ap-web" className="input" value={web} onChange={(x) => setWeb(x.target.value)} placeholder="https://" />
      </Field>
      <div>
        <button className="btn btn-primary" disabled={!name.trim() || !bio.trim() || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : first ? 'Send application' : 'Save'}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ payouts (Stripe Connect)

interface PayoutsData {
  hasAccount: boolean;
  ready: boolean;
  statusLabel: string;
  stillNeeded?: number;
  feePercent: number;
  paymentsSetUp: boolean;
  error?: string;
}

function Payouts() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = useQuery({ queryKey: [...MQK, 'payouts'], queryFn: () => api.get<PayoutsData>('/market/teach/payouts') });
  useEffect(() => {
    if (params.get('payouts') === 'back') {
      q.refetch().then((r) => toast(r.data?.ready ? 'Payouts are ready. You can sell courses.' : 'Stripe still needs a few details.'));
      params.delete('payouts');
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const start = useMutation({
    mutationFn: () => api.post<{ url: string }>('/market/teach/payouts/start'),
    onSuccess: (r) => window.location.assign(r.url),
    onError: (e) => toast(errorText(e), true),
  });
  const dash = useMutation({
    mutationFn: () => api.post<{ url: string }>('/market/teach/payouts/dashboard'),
    onSuccess: (r) => window.open(r.url, '_blank', 'noopener'),
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Section title="Payouts">
      <Load q={q}>
        {(p) => (
          <Card>
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div className="grow" style={{ minWidth: 220 }}>
                <p className="bold small">{p.statusLabel}</p>
                <p className="tiny muted">
                  Stripe pays your share straight to your bank. Vela Muse keeps {p.feePercent}% of each sale.
                  {!p.ready && p.hasAccount && p.stillNeeded ? ` Stripe still needs ${p.stillNeeded} detail${p.stillNeeded === 1 ? '' : 's'}.` : ''}
                </p>
                {!p.paymentsSetUp && <p className="tiny" style={{ color: 'var(--danger-text)' }}>Vela Muse hasn't turned on payments yet.</p>}
              </div>
              {p.ready ? (
                <button className="btn btn-ghost btn-sm" disabled={dash.isPending} onClick={() => dash.mutate()}>Open Stripe dashboard</button>
              ) : (
                <button className="btn btn-primary btn-sm" disabled={start.isPending || !p.paymentsSetUp} onClick={() => start.mutate()}>
                  {start.isPending ? 'Opening Stripe…' : p.hasAccount ? 'Finish Stripe setup' : 'Set up payouts'}
                </button>
              )}
            </div>
            <p className="tiny muted" style={{ marginTop: 8 }}>Only needed for paid courses. Free courses and courses included in plans need no payouts.</p>
          </Card>
        )}
      </Load>
    </Section>
  );
}

// ------------------------------------------------------------------ courses

function MyCourses({ h, admin }: { h: MarketHome; admin?: boolean }) {
  const q = useQuery({ queryKey: [...MQK, 'teach-courses'], queryFn: () => api.get<CourseCard[]>('/market/teach/courses') });
  const [creating, setCreating] = useState(false);
  return (
    <Section title={admin ? 'Vela Muse courses' : 'Your courses'} count={q.data?.length}
      action={<button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={15} aria-hidden="true" /> New course</button>}>
      <Load q={q}>
        {(l) => (
          <CourseGrid list={l} to={(c) => `/app/marketplace/teach/${c.id}`}
            empty={<Empty icon={<EmptyIcon />} title="No courses yet" message="Create a course, add its steps, then send it." />}
            extra={(c) => (
              <>
                {c.status === 'SENT_BACK' && c.reviewNote && <p className="tiny" style={{ color: 'var(--danger-text)' }}>Vela Muse: {c.reviewNote}</p>}
                <p className="tiny muted">{c.learners ?? 0} learners{c.access === 'PAID' ? ` · ${c.sales ?? 0} sold` : ''}</p>
              </>
            )} />
        )}
      </Load>
      {creating && <NewCourse h={h} onClose={() => setCreating(false)} />}
    </Section>
  );
}

function NewCourse({ h, onClose }: { h: MarketHome; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState('');
  const create = useMutation({
    mutationFn: () => api.post<CourseCard>('/market/teach/courses', { title: title.trim(), categoryId: cat ? Number(cat) : null, access: 'FREE', level: 'BEGINNER' }),
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: MQK }); navigate(`/app/marketplace/teach/${c.id}`); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title="New course"
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!title.trim() || create.isPending} onClick={() => create.mutate()}>{create.isPending ? 'Creating…' : 'Create and add steps'}</button></>}>
      <div className="stack">
        <Field label="Title" htmlFor="nc-title"><input id="nc-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Fade fundamentals" /></Field>
        <Field label="Category" htmlFor="nc-cat">
          <select id="nc-cat" className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Pick later</option>
            {h.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <p className="tiny muted">You can change everything later. Nothing is public until it's published.</p>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ the course editor (/app/marketplace/teach/:id)

interface TeachCourse extends CourseCard {
  description: string | null;
  stepList: StepFull[];
}

export function CourseEditor() {
  const { id } = useParams();
  const q = useQuery({ queryKey: [...MQK, 'teach-course', id], queryFn: () => api.get<TeachCourse>(`/market/teach/courses/${id}`) });
  const home = useMarketHome();
  return (
    <div className="stack-lg">
      <Link to="/app/marketplace?tab=teach" className="btn btn-text btn-sm" style={{ alignSelf: 'flex-start', justifySelf: 'start' }}><ArrowLeft size={16} aria-hidden="true" /> Teach</Link>
      <Load q={q}>{(c) => home.data ? <Editor key={c.id} c={c} h={home.data} /> : null}</Load>
    </div>
  );
}

function Editor({ c, h }: { c: TeachCourse; h: MarketHome }) {
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState(c.title);
  const [summary, setSummary] = useState(c.summary ?? '');
  const [description, setDescription] = useState(c.description ?? '');
  const [cat, setCat] = useState(c.categoryId ? String(c.categoryId) : '');
  const [sub, setSub] = useState(c.subCategoryId ? String(c.subCategoryId) : '');
  const [level, setLevel] = useState<Level | ''>(c.level ?? '');
  const [access, setAccess] = useState<Access>(c.access);
  const [price, setPrice] = useState(c.price != null ? String(c.price) : '');
  const [coverId, setCoverId] = useState<string | null>(c.coverId);
  const [coverUrl, setCoverUrl] = useState<string | null>(c.coverUrl);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [step, setStep] = useState<StepFull | 'new' | null>(null);
  const [deleting, setDeleting] = useState<StepFull | null>(null);
  const [retiring, setRetiring] = useState(false);
  const coverInput = useRef<HTMLInputElement>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: MQK });
  const admin = h.me.isAdmin;
  const subs = h.categories.find((x) => String(x.id) === cat)?.subs ?? [];
  const locked = c.status === 'IN_REVIEW' && !admin;
  const body = () => ({
    title: title.trim(), summary: summary.trim() || null, description: description.trim() || null,
    categoryId: cat ? Number(cat) : null, subCategoryId: sub ? Number(sub) : null, level: level || null,
    access, price: access === 'PAID' ? Number(price) : null, coverId,
  });
  const save = useMutation({
    mutationFn: () => api.put<TeachCourse>(`/market/teach/courses/${c.id}`, body()),
    onSuccess: () => { toast('Saved'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const submit = useMutation({
    mutationFn: async () => {
      await api.put(`/market/teach/courses/${c.id}`, body());
      return api.post<CourseCard & { message?: string }>(`/market/teach/courses/${c.id}/submit`);
    },
    onSuccess: (r) => { toast(r.status === 'PUBLISHED' ? 'Published. It’s in the Marketplace now.' : 'Sent to Vela Muse for review.'); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const retire = useMutation({
    mutationFn: () => api.post(`/market/teach/courses/${c.id}/archive`),
    onSuccess: () => { toast('Retired. People who have it keep it.'); setRetiring(false); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: (sid: number) => api.del(`/market/teach/courses/${c.id}/steps/${sid}`),
    onSuccess: () => { setDeleting(null); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });
  const move = useMutation({
    mutationFn: (ids: number[]) => api.post(`/market/teach/courses/${c.id}/steps/order`, { stepIds: ids }),
    onSuccess: refresh,
    onError: (e) => toast(errorText(e), true),
  });
  const swap = (i: number, j: number) => {
    const ids = c.stepList.map((s) => s.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    move.mutate(ids);
  };
  const pickCover = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { toast('The cover must be a picture', true); return; }
    setUploadingCover(true);
    try {
      const a = await uploadAcademyFile(f, 'COURSE_FILE');
      setCoverId(a.id);
      setCoverUrl(null);
      const r = await api.get<{ url: string }>(`/academy/videos/${a.id}/link`);
      setCoverUrl(r.url);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUploadingCover(false);
    }
  };
  const sendLabel = admin ? 'Publish' : 'Send for review';

  return (
    <>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <h1 className="grow" style={{ fontSize: 26, margin: 0 }}>{c.title}</h1>
        <Pill tone={statusTone(c.status)}>{c.statusLabel}</Pill>
      </div>
      {c.status === 'SENT_BACK' && c.reviewNote && <Banner tone="warn">Vela Muse sent this back: {c.reviewNote}</Banner>}
      {c.status === 'IN_REVIEW' && !admin && <Banner tone="info">Waiting for Vela Muse to review it. You can edit it again once it's published or sent back.</Banner>}
      {c.status === 'PUBLISHED' && <Banner tone="ok">Published. Changes you save show in the Marketplace straight away.</Banner>}

      <Section title="Details">
        <Card>
          <fieldset disabled={locked} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="row-top" style={{ gap: 16, flexWrap: 'wrap' }}>
              <div style={{ width: 220 }} className="stack">
                <Cover url={coverUrl} title={c.title} />
                <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { pickCover(e.target.files?.[0]); e.target.value = ''; }} />
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={uploadingCover} onClick={() => coverInput.current?.click()}>
                    <Upload size={14} aria-hidden="true" /> {uploadingCover ? 'Uploading…' : coverId ? 'Change cover' : 'Add a cover'}
                  </button>
                  {coverId && <button type="button" className="btn btn-text btn-sm" onClick={() => { setCoverId(null); setCoverUrl(null); }}>Remove</button>}
                </div>
              </div>
              <div className="grow stack" style={{ minWidth: 260 }}>
                <Field label="Title" htmlFor="ce-title"><input id="ce-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <Field label="Short summary" htmlFor="ce-sum" hint="Shown on the course card."><input id="ce-sum" className="input" value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
              </div>
            </div>
            <Field label="What learners will get" htmlFor="ce-desc">
              <textarea id="ce-desc" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div className="grid-3">
              <Field label="Category" htmlFor="ce-cat">
                <select id="ce-cat" className="select" value={cat} onChange={(e) => { setCat(e.target.value); setSub(''); }}>
                  <option value="">None</option>
                  {h.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Sub-category" htmlFor="ce-sub">
                <select id="ce-sub" className="select" value={sub} onChange={(e) => setSub(e.target.value)} disabled={!subs.length}>
                  <option value="">None</option>
                  {subs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Level" htmlFor="ce-level">
                <select id="ce-level" className="select" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                  <option value="">Any level</option>
                  {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid-2">
              <Field label="Who can take it" htmlFor="ce-access" hint={ACCESS.find((a) => a.value === access)?.hint}>
                <select id="ce-access" className="select" value={access} onChange={(e) => setAccess(e.target.value as Access)}>
                  {ACCESS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              </Field>
              {access === 'PAID' && (
                <Field label="Price (US$)" htmlFor="ce-price" hint={admin ? undefined : 'You get your share after the Vela Muse fee. Needs payouts set up.'}>
                  <input id="ce-price" className="input" type="number" min={1} max={5000} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
                </Field>
              )}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn-ghost" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
            </div>
          </fieldset>
        </Card>
      </Section>

      <Section title="Steps" count={c.stepList.length}
        action={!locked && <button className="btn btn-primary btn-sm" onClick={() => setStep('new')}><Plus size={15} aria-hidden="true" /> Add a step</button>}>
        <Card>
          {c.stepList.length === 0 ? <p className="muted">No steps yet. Add a video, a PDF or practice instructions as step 1.</p> : c.stepList.map((s, i) => (
            <div key={s.id} className="mk-step">
              <span className="mk-step-num">{s.position}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <p className="bold small">{s.title} {s.preview && <Pill tone="ok">Free preview</Pill>}</p>
                <p className="tiny muted row" style={{ gap: 8 }}>
                  {s.video && <span className="row" style={{ gap: 3 }}><PlayCircle size={13} aria-hidden="true" /> {durationLabel(s.video.durationSeconds) || 'Video'}</span>}
                  {s.files.length > 0 && <span className="row" style={{ gap: 3 }}><FileText size={13} aria-hidden="true" /> {s.files.length} {s.files.length === 1 ? 'file' : 'files'}</span>}
                  {s.body && <span>Notes</span>}
                </p>
              </div>
              {!locked && (
                <>
                  <button className="icon-btn" aria-label={`Move ${s.title} up`} disabled={i === 0 || move.isPending} onClick={() => swap(i, i - 1)}><ArrowUp size={16} /></button>
                  <button className="icon-btn" aria-label={`Move ${s.title} down`} disabled={i === c.stepList.length - 1 || move.isPending} onClick={() => swap(i, i + 1)}><ArrowDown size={16} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setStep(s)}>Edit</button>
                  <button className="icon-btn" aria-label={`Delete ${s.title}`} onClick={() => setDeleting(s)}><Trash2 size={16} /></button>
                </>
              )}
            </div>
          ))}
        </Card>
      </Section>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {!locked && (c.status === 'DRAFT' || c.status === 'SENT_BACK') && (
          <button className="btn btn-primary" disabled={submit.isPending || !c.stepList.length} onClick={() => submit.mutate()}>
            {submit.isPending ? 'Sending…' : sendLabel}
          </button>
        )}
        {c.status === 'ARCHIVED' && !locked && <button className="btn btn-primary" disabled={submit.isPending} onClick={() => submit.mutate()}>{admin ? 'Publish again' : 'Send for review again'}</button>}
        <button className="btn btn-ghost" onClick={() => navigate(`/app/marketplace/${c.id}`)}><Eye size={15} aria-hidden="true" /> See it as a learner</button>
        {c.status !== 'ARCHIVED' && c.status !== 'DRAFT' && <button className="btn btn-text" onClick={() => setRetiring(true)}>Retire course</button>}
      </div>

      {step && <StepEditor courseId={c.id} step={step === 'new' ? null : step} onClose={() => setStep(null)} onSaved={() => { setStep(null); refresh(); }} />}
      <Confirm open={!!deleting} title="Delete this step?" message={`“${deleting?.title}” is removed from the course. Its uploaded video and files stay in your uploads.`}
        confirm="Delete step" danger busy={del.isPending} onConfirm={() => deleting && del.mutate(deleting.id)} onClose={() => setDeleting(null)} />
      <Confirm open={retiring} title="Retire this course?" message="It leaves the Marketplace. People who already have it keep it. You can send it again later."
        confirm="Retire" busy={retire.isPending} onConfirm={() => retire.mutate()} onClose={() => setRetiring(false)} />
    </>
  );
}

function StepEditor({ courseId, step, onClose, onSaved }: { courseId: number; step: StepFull | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(step?.title ?? '');
  const [body, setBody] = useState(step?.body ?? '');
  const [video, setVideo] = useState<{ id: string; durationSeconds: number | null } | null>(step?.video ?? null);
  const [files, setFiles] = useState<MediaFile[]>(step?.files ?? []);
  const [preview, setPreview] = useState(step?.preview ?? false);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const videoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: () => {
      const b = { title: title.trim(), body: body.trim() || null, videoId: video?.id ?? null, fileIds: files.map((f) => f.id), preview };
      return step ? api.put(`/market/teach/courses/${courseId}/steps/${step.id}`, b) : api.post(`/market/teach/courses/${courseId}/steps`, b);
    },
    onSuccess: onSaved,
    onError: (e) => toast(errorText(e), true),
  });
  const pickVideo = async (f: File | undefined) => {
    if (!f) return;
    setProgress(0);
    try {
      const a = await uploadVideo(f, 'COURSE_VIDEO', setProgress);
      setVideo({ id: a.id, durationSeconds: a.durationSeconds ?? null });
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setProgress(null);
    }
  };
  const pickFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploadingFiles(true);
    try {
      for (const f of Array.from(list)) {
        const a = await uploadAcademyFile(f, 'COURSE_FILE');
        setFiles((x) => [...x, { id: a.id, fileName: a.fileName ?? f.name, contentType: a.contentType ?? f.type, sizeBytes: a.sizeBytes ?? f.size, streamPath: a.streamPath ?? '' }]);
      }
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUploadingFiles(false);
    }
  };
  const busy = progress !== null || uploadingFiles;
  return (
    <Modal open onClose={onClose} wide title={step ? `Edit step ${step.position}` : 'Add a step'}
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!title.trim() || busy || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save step'}</button></>}>
      <div className="stack">
        <Field label="Step title" htmlFor="st-title"><input id="st-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Sectioning the back" /></Field>
        <div className="stack" style={{ gap: 6 }}>
          <p className="bold small">Video</p>
          <input ref={videoInput} type="file" accept="video/*" hidden onChange={(e) => { pickVideo(e.target.files?.[0]); e.target.value = ''; }} />
          {progress !== null ? (
            <p className="small">Uploading video… {Math.round(progress * 100)}%</p>
          ) : video ? (
            <div className="row" style={{ gap: 8 }}>
              <PlayCircle size={18} aria-hidden="true" /><span className="small grow">Video added{video.durationSeconds ? ` (${durationLabel(video.durationSeconds)})` : ''}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => videoInput.current?.click()}>Replace</button>
              <button className="btn btn-text btn-sm" onClick={() => setVideo(null)}>Remove</button>
            </div>
          ) : (
            <div><button className="btn btn-ghost btn-sm" onClick={() => videoInput.current?.click()}><Upload size={14} aria-hidden="true" /> Upload a video (up to 100 MB)</button></div>
          )}
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <p className="bold small">Files (PDFs, pictures, slides)</p>
          <input ref={fileInput} type="file" multiple accept={LESSON_FILE_ACCEPT} hidden onChange={(e) => { pickFiles(e.target.files); e.target.value = ''; }} />
          {files.map((f) => (
            <div key={f.id} className="row" style={{ gap: 8 }}>
              <FileText size={16} aria-hidden="true" /><span className="small grow ellipsis">{f.fileName ?? 'File'}</span>
              <span className="tiny muted">{sizeLabel(f.sizeBytes)}</span>
              <button className="icon-btn" aria-label={`Remove ${f.fileName ?? 'file'}`} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}><X size={15} /></button>
            </div>
          ))}
          <div><button className="btn btn-ghost btn-sm" disabled={uploadingFiles} onClick={() => fileInput.current?.click()}><Upload size={14} aria-hidden="true" /> {uploadingFiles ? 'Uploading…' : 'Add files'}</button></div>
        </div>
        <Field label="Notes or practice instructions" htmlFor="st-body">
          <textarea id="st-body" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} placeholder="What to do in this step, what to look for, practice tasks" />
        </Field>
        <div className="row-top">
          <div className="grow">
            <p className="bold small">Free preview</p>
            <p className="tiny muted">Anyone can open this step before getting the course.</p>
          </div>
          <Switch label="Free preview" checked={preview} onChange={setPreview} />
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ services and requests

function MyServices() {
  const q = useQuery({ queryKey: [...MQK, 'my-services'], queryFn: () => api.get<Offer[]>('/market/teach/services') });
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  return (
    <Section title="Live classes, coaching and workshops" count={q.data?.length}
      action={<button className="btn btn-ghost btn-sm" onClick={() => setEditing('new')}><Plus size={15} aria-hidden="true" /> Add a service</button>}>
      <Load q={q}>
        {(l) =>
          l.length === 0 ? <p className="muted small">List what you offer: schools and stylists can ask you about it.</p> : (
            <div className="list">
              {l.map((o) => (
                <div key={o.id} className="list-row">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p className="bold small">{o.title}</p>
                    <p className="tiny muted">{[o.kindLabel, o.whereLabel, o.priceLabel, o.duration].filter(Boolean).join(' · ')}</p>
                  </div>
                  {!o.active && <Pill tone="warn">Hidden</Pill>}
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(o)}>Edit</button>
                </div>
              ))}
            </div>
          )
        }
      </Load>
      {editing && <OfferEditor offer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function OfferEditor({ offer, onClose }: { offer: Offer | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState(offer?.title ?? '');
  const [kind, setKind] = useState<OfferKind>(offer?.kind ?? 'LIVE_CLASS');
  const [where, setWhere] = useState<OfferWhere>(offer?.whereHeld ?? 'ONLINE');
  const [city, setCity] = useState(offer?.city ?? '');
  const [price, setPrice] = useState(offer?.price != null ? String(offer.price) : '');
  const [priceNote, setPriceNote] = useState(offer?.priceNote ?? '');
  const [duration, setDuration] = useState(offer?.duration ?? '');
  const [desc, setDesc] = useState(offer?.description ?? '');
  const [active, setActive] = useState(offer?.active ?? true);
  const save = useMutation({
    mutationFn: () => {
      const b = { title: title.trim(), kind, whereHeld: where, city: city.trim() || null, price: price ? Number(price) : null, priceNote: priceNote.trim() || null,
        duration: duration.trim() || null, description: desc.trim() || null, active };
      return offer ? api.put(`/market/teach/services/${offer.id}`, b) : api.post('/market/teach/services', b);
    },
    onSuccess: () => { toast('Saved'); qc.invalidateQueries({ queryKey: MQK }); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={offer ? 'Edit service' : 'Add a service'}
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button></>}>
      <div className="stack">
        <Field label="Title" htmlFor="of-title"><input id="of-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Balayage masterclass" /></Field>
        <div className="grid-2">
          <Field label="Kind" htmlFor="of-kind">
            <select id="of-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value as OfferKind)}>{OFFER_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
          </Field>
          <Field label="Where" htmlFor="of-where">
            <select id="of-where" className="select" value={where} onChange={(e) => setWhere(e.target.value as OfferWhere)}>{OFFER_WHERE.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
          </Field>
        </div>
        {where !== 'ONLINE' && <Field label="City" htmlFor="of-city"><input id="of-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} /></Field>}
        <div className="grid-2">
          <Field label="Price (US$)" htmlFor="of-price" hint="Leave empty for “Ask for a price”."><input id="of-price" className="input" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="Price note" htmlFor="of-pnote"><input id="of-pnote" className="input" value={priceNote} onChange={(e) => setPriceNote(e.target.value)} placeholder="per person, per hour" /></Field>
        </div>
        <Field label="How long" htmlFor="of-dur"><input id="of-dur" className="input" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="3 hours, 6 weeks" /></Field>
        <Field label="Description" htmlFor="of-desc"><textarea id="of-desc" className="textarea" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="row-top">
          <div className="grow"><p className="bold small">Show in the Marketplace</p></div>
          <Switch label="Show in the Marketplace" checked={active} onChange={setActive} />
        </div>
      </div>
    </Modal>
  );
}

function Requests() {
  const q = useQuery({ queryKey: [...MQK, 'incoming'], queryFn: () => api.get<OfferRequest[]>('/market/teach/requests') });
  const [replying, setReplying] = useState<OfferRequest | null>(null);
  return (
    <Section title="Requests" count={q.data?.length}>
      <Load q={q}>
        {(l) =>
          l.length === 0 ? <p className="muted small">When someone asks about a service, it shows here.</p> : (
            <div className="list">
              {l.map((r) => (
                <div key={r.id} className="list-row" style={{ alignItems: 'flex-start' }}>
                  <div className="grow stack" style={{ gap: 4, minWidth: 0 }}>
                    <p className="bold small">{r.fromName}{r.fromBusiness ? ` · ${r.fromBusiness}` : ''} <span className="tiny muted">about {r.offerTitle}</span></p>
                    <p className="small">{r.message}</p>
                    <p className="tiny muted">{[r.preferredDate && `When: ${r.preferredDate}`, r.contact && `Contact: ${r.contact}`, longDate(r.createdAt)].filter(Boolean).join(' · ')}</p>
                    {r.reply && <p className="small muted">You replied: {r.reply}</p>}
                  </div>
                  <Pill tone={statusTone(r.status)}>{r.status === 'NEW' ? 'New' : r.status === 'ANSWERED' ? 'Answered' : 'Closed'}</Pill>
                  {r.status !== 'CLOSED' && <button className="btn btn-primary btn-sm" onClick={() => setReplying(r)}>{r.reply ? 'Reply again' : 'Reply'}</button>}
                </div>
              ))}
            </div>
          )
        }
      </Load>
      {replying && <ReplyModal r={replying} onClose={() => setReplying(null)} />}
    </Section>
  );
}

function ReplyModal({ r, onClose }: { r: OfferRequest; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [reply, setReply] = useState('');
  const [close, setClose] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post(`/market/teach/requests/${r.id}/reply`, { reply: reply.trim(), close }),
    onSuccess: () => { toast('Reply sent'); qc.invalidateQueries({ queryKey: MQK }); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={`Reply to ${r.fromName}`}
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!reply.trim() || send.isPending} onClick={() => send.mutate()}>{send.isPending ? 'Sending…' : 'Send reply'}</button></>}>
      <div className="stack">
        <p className="small muted">“{r.message}”</p>
        <Field label="Your reply" htmlFor="rp-text"><textarea id="rp-text" className="textarea" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Dates, price, how to book" /></Field>
        <label className="check"><input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} /><span className="small">Close this request after replying</span></label>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ earnings

function Earnings() {
  const q = useQuery({ queryKey: [...MQK, 'earnings'], queryFn: () => api.get<{ totals: { sales: number; yourShare: number; platformFee: number; count: number }; feePercent: number; sales: Sale[] }>('/market/teach/earnings') });
  return (
    <Section title="Earnings">
      <Load q={q}>
        {(d) => (
          <div className="stack">
            <div className="grid-3">
              <Stat label="Sales" value={money(d.totals.sales)} hint={`${d.totals.count} paid`} />
              <Stat label="Your share" value={money(d.totals.yourShare)} />
              <Stat label={`Vela Muse fee (${d.feePercent}%)`} value={money(d.totals.platformFee)} />
            </div>
            {d.sales.length > 0 && (
              <div className="list">
                {d.sales.map((s) => (
                  <div key={s.id} className="list-row">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <p className="bold small ellipsis">{s.courseTitle}</p>
                      <p className="tiny muted">{s.forLabel} · {longDate(s.paidAt ?? s.createdAt)}</p>
                    </div>
                    <span className="small">{money(s.educatorShare)}</span>
                    <Pill tone={statusTone(s.status)}>{s.statusLabel}</Pill>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Load>
    </Section>
  );
}
