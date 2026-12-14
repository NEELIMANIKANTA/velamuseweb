// Portfolios: students and stylists keep photos and videos of their work, share a link (for example with
// employers), and are found by clients by specialty. Work with a real client is shared only with the client's OK.
import { useState } from 'react';
import './growth.css';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, Copy, Images, Link2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { api, errorText, serverUrl } from '@/lib/api';
import { Card, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Segmented, Switch, useToast, type Tone } from '@/components/ui';
import { CATEGORY_LABEL, type Category, type Media, type MyPortfolio, type ProProfile, type Work } from './types';

const KEY = ['portfolio', 'me'] as const;

// ------------------------------------------------------------------ shared pieces

export function MediaView({ m, alt, small }: { m: Media; alt: string; small?: boolean }) {
  const h = small ? 150 : 240;
  return m.type === 'VIDEO'
    ? <video className="pf-media" style={{ height: h }} src={serverUrl(m.url)} controls preload="metadata" aria-label={alt} />
    : <img className="pf-media" style={{ height: h }} src={serverUrl(m.url)} alt={alt} loading="lazy" />;
}

function consentPill(w: Work): { text: string; tone: Tone } | null {
  if (w.category !== 'CLIENT') return null;
  switch (w.consent) {
    case 'GIVEN': return { text: w.consentMethod === 'SIGNED' ? 'Signed photo release' : 'Client agreed', tone: 'ok' };
    case 'REQUESTED': return { text: 'Waiting for the client', tone: 'warn' };
    case 'DECLINED': return { text: 'Client said no', tone: 'danger' };
    case 'WITHDRAWN': return { text: 'Client withdrew', tone: 'danger' };
    default: return { text: 'Client permission needed to share', tone: 'neutral' };
  }
}

/** A piece of work: before and after, video, title and notes. */
export function WorkCard({ w, actions, showPrivacy }: { w: Work; actions?: React.ReactNode; showPrivacy?: boolean }) {
  const consent = showPrivacy ? consentPill(w) : null;
  return (
    <Card className="pf-card">
      <div className="pf-shots">
        {w.before && (
          <figure className="pf-shot"><MediaView m={w.before} alt={`${w.title}, before`} small /><figcaption>Before</figcaption></figure>
        )}
        {w.media.map((m, i) => (
          <figure className="pf-shot" key={m.id}>
            <MediaView m={m} alt={`${w.title}${w.media.length > 1 ? `, ${i + 1}` : ''}`} small />
            {w.before && i === 0 && <figcaption>After</figcaption>}
          </figure>
        ))}
      </div>
      <div className="row between" style={{ alignItems: 'flex-start', marginTop: 10 }}>
        <div style={{ minWidth: 0 }}>
          <p className="bold">{w.title}</p>
          <p className="tiny muted">{[CATEGORY_LABEL[w.category], w.serviceName].filter(Boolean).join(' · ')}</p>
        </div>
        {actions}
      </div>
      {w.caption && <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-line' }}>{w.caption}</p>}
      {showPrivacy && (
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          <Pill tone={w.shownOutside ? 'ok' : 'neutral'}>{w.shownOutside ? 'Shown on your link' : w.visibility === 'SHARED' ? 'Not shown yet' : 'Private'}</Pill>
          {consent && <Pill tone={consent.tone}>{consent.text}</Pill>}
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ my profile and specialties

function ProfileCard({ me }: { me: MyPortfolio }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [bio, setBio] = useState(me.bio ?? '');
  const [specs, setSpecs] = useState<string[]>(me.specialties);
  const [custom, setCustom] = useState('');
  const [listed, setListed] = useState(!!me.listed);
  const options = [...new Set([...(me.standardSpecialties ?? []), ...specs])];
  const toggle = (s: string) => setSpecs((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  const save = useMutation({
    mutationFn: () => api.put<ProProfile>('/pro/me', { bio, specialties: specs, listed: me.canBeListed ? listed : undefined }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); toast('Profile saved'); },
    onError: (e) => toast(errorText(e), true),
  });
  const addCustom = () => {
    const t = custom.trim();
    if (t && !specs.some((x) => x.toLowerCase() === t.toLowerCase())) setSpecs([...specs, t]);
    setCustom('');
  };
  return (
    <Card>
      <Field label="About you (optional)" htmlFor="pro-bio" hint="A line or two clients and employers will read.">
        <textarea id="pro-bio" className="textarea" rows={3} maxLength={400} value={bio} onChange={(e) => setBio(e.target.value)} />
      </Field>
      <p className="small bold" style={{ marginTop: 12 }}>Specialties <span className="muted">({specs.length} of 10)</span></p>
      <div className="row wrap" style={{ gap: 6, marginTop: 6 }} role="group" aria-label="Specialties">
        {options.map((s) => (
          <button key={s} type="button" className="chip" aria-pressed={specs.includes(s)} onClick={() => toggle(s)}>{s}</button>
        ))}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <input className="input" aria-label="Add your own specialty" placeholder="Add your own" maxLength={40} value={custom}
          onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
        <button className="btn btn-ghost" type="button" onClick={addCustom} disabled={!custom.trim()}>Add</button>
      </div>
      {me.canBeListed && (
        <div className="row between" style={{ marginTop: 14 }}>
          <div>
            <p className="small bold">Show me in client search</p>
            <p className="tiny muted">
              {me.discoveryOn ? 'Clients looking for your specialties can find you and see your shared work.'
                : 'Your business has client search turned off, so you won\'t show yet.'}
            </p>
          </div>
          <Switch label="Show me in client search" checked={listed} onChange={setListed} />
        </div>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn btn-primary" disabled={save.isPending || specs.length > 10} onClick={() => save.mutate()}>Save profile</button>
      </div>
    </Card>
  );
}

function ShareCard({ me }: { me: MyPortfolio }) {
  const qc = useQueryClient();
  const toast = useToast();
  const share = useMutation({
    mutationFn: (on: boolean) => api.post<ProProfile>('/pro/me/share', { on }),
    onSuccess: (_, on) => { qc.invalidateQueries({ queryKey: KEY }); toast(on ? 'Share link ready' : 'Sharing turned off'); },
    onError: (e) => toast(errorText(e), true),
  });
  if (!me.portfoliosOn) {
    return <Card><p className="small muted">Your business has portfolio sharing turned off. Your work stays private; your instructors and managers can still see it.</p></Card>;
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(me.shareUrl ?? ''); toast('Link copied'); } catch { toast('Copy the link from the box', true); }
  };
  return (
    <Card>
      <p className="small muted">Anyone with the link sees your profile and the work you chose to show. Work with a client shows only after the client agrees.</p>
      {me.shareUrl ? (
        <>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <input className="input" readOnly value={me.shareUrl} aria-label="Your portfolio link" onFocus={(e) => e.target.select()} />
            <button className="btn btn-ghost" onClick={copy}><Copy size={16} /> Copy</button>
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <a className="btn btn-text btn-sm" href={me.shareUrl} target="_blank" rel="noreferrer"><Link2 size={16} /> Open</a>
            <button className="btn btn-text btn-sm" disabled={share.isPending} onClick={() => share.mutate(true)}><RefreshCw size={16} /> New link (the old one stops working)</button>
            <button className="btn btn-text btn-sm btn-danger-text" disabled={share.isPending} onClick={() => share.mutate(false)}><X size={16} /> Turn off</button>
          </div>
        </>
      ) : (
        <button className="btn btn-primary" style={{ marginTop: 10 }} disabled={share.isPending} onClick={() => share.mutate(true)}><Link2 size={16} /> Create my portfolio link</button>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ add or edit a piece

interface Practice { id: number; title: string | null; status: string; grade: number | null; createdAt: string; videoId?: string | null; photoIds?: string[] }

function ItemModal({ item, onClose }: { item: Work | null | 'new'; onClose: () => void }) {
  const editing = item && item !== 'new' ? item : null;
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(editing?.title ?? '');
  const [service, setService] = useState(editing?.serviceName ?? '');
  const [caption, setCaption] = useState(editing?.caption ?? '');
  const [category, setCategory] = useState<Category>(editing?.category ?? 'MANNEQUIN');
  const [media, setMedia] = useState<Media[]>(editing?.media ?? []);
  const [before, setBefore] = useState<Media | null>(editing?.before ?? null);
  const [shared, setShared] = useState(editing?.visibility === 'SHARED');
  const [method, setMethod] = useState<'LATER' | 'APP' | 'SIGNED'>('LATER');
  const [clientEmail, setClientEmail] = useState('');
  const [clientName, setClientName] = useState(editing?.consentClientName ?? '');
  const [releaseOk, setReleaseOk] = useState(false);
  const [uploading, setUploading] = useState(0);

  const upload = async (files: FileList | null, asBefore: boolean) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, asBefore ? 1 : 6 - media.length);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const form = new FormData();
        form.append('file', f);
        const m = await api.upload<Media>('/portfolio/media', form);
        if (asBefore) setBefore(m); else setMedia((cur) => [...cur, m].slice(0, 6));
      } catch (e) {
        toast(errorText(e), true);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const needsConsent = category === 'CLIENT' && shared && editing?.consent !== 'GIVEN';
  const save = useMutation({
    mutationFn: () => {
      const body = {
        title, caption, serviceName: service, category, visibility: shared ? 'SHARED' : 'PRIVATE',
        mediaIds: media.map((m) => m.id), beforeMediaId: before?.id ?? '',
        consentMethod: needsConsent && method !== 'LATER' ? method : undefined,
        clientEmail: method === 'APP' ? clientEmail : undefined,
        clientName: method === 'SIGNED' ? clientName : undefined,
      };
      return editing ? api.put<Work>(`/portfolio/${editing.id}`, body) : api.post<Work>('/portfolio', body);
    },
    onSuccess: (w) => {
      qc.invalidateQueries({ queryKey: KEY });
      toast(w?.consent === 'REQUESTED' && method === 'APP' ? 'Saved. We asked the client in the app.' : 'Saved');
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const canSave = title.trim().length >= 2 && media.length > 0 && uploading === 0
    && !(needsConsent && method === 'APP' && !clientEmail.includes('@'))
    && !(needsConsent && method === 'SIGNED' && (clientName.trim().length < 2 || !releaseOk));

  return (
    <Modal open={!!item} onClose={onClose} wide title={editing ? 'Edit work' : 'Add work'}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!canSave || save.isPending} onClick={() => save.mutate()}>Save</button>
      </>}>
      <div className="stack">
        <Field label="Title" htmlFor="pf-title"><input id="pf-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Balayage with face frame" /></Field>
        <Segmented label="What is it" value={category} onChange={setCategory}
          options={(['CLIENT', 'MANNEQUIN', 'ASSIGNMENT', 'OTHER'] as Category[]).map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
        <Field label="Service (optional)" htmlFor="pf-service"><input id="pf-service" className="input" maxLength={80} value={service} onChange={(e) => setService(e.target.value)} placeholder="Women's haircut" /></Field>
        <div>
          <p className="small bold">Photos or video <span className="muted">({media.length} of 6)</span></p>
          <div className="pf-shots" style={{ marginTop: 6 }}>
            {media.map((m) => (
              <figure className="pf-shot" key={m.id}>
                <MediaView m={m} alt="Uploaded" small />
                <button className="btn btn-text btn-sm" aria-label="Remove this photo" onClick={() => setMedia(media.filter((x) => x.id !== m.id))}><X size={14} /> Remove</button>
              </figure>
            ))}
          </div>
          {media.length < 6 && (
            <label className="btn btn-ghost" style={{ marginTop: 6 }}>
              <Camera size={16} /> {uploading ? 'Uploading…' : 'Take or choose photos or a video'}
              <input type="file" accept="image/*,video/mp4,video/quicktime,video/webm" multiple hidden aria-label="Photos or video" onChange={(e) => { upload(e.target.files, false); e.target.value = ''; }} />
            </label>
          )}
        </div>
        <div>
          <p className="small bold">Before photo (optional)</p>
          {before ? (
            <div className="pf-shots" style={{ marginTop: 6 }}>
              <figure className="pf-shot"><MediaView m={before} alt="Before" small />
                <button className="btn btn-text btn-sm" onClick={() => setBefore(null)}><X size={14} /> Remove</button></figure>
            </div>
          ) : (
            <label className="btn btn-ghost" style={{ marginTop: 6 }}>
              <Camera size={16} /> Add a before photo
              <input type="file" accept="image/*" hidden aria-label="Before photo" onChange={(e) => { upload(e.target.files, true); e.target.value = ''; }} />
            </label>
          )}
        </div>
        <Field label="Notes (optional)" htmlFor="pf-caption"><textarea id="pf-caption" className="textarea" rows={3} maxLength={600} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Products, technique, how long it took" /></Field>
        <div className="row between">
          <div>
            <p className="small bold">Show on my portfolio link and profile</p>
            <p className="tiny muted">Off: only you, your instructors and managers see it.</p>
          </div>
          <Switch label="Show on my portfolio link and profile" checked={shared} onChange={setShared} />
        </div>
        {needsConsent && (
          <Card>
            <p className="small bold">The client's permission</p>
            <p className="tiny muted">Photos of a client are shown only after the client agrees.</p>
            <div className="stack" style={{ marginTop: 8 }}>
              <Segmented label="How the client agrees" value={method} onChange={setMethod}
                options={[{ value: 'APP', label: 'Ask in the app' }, { value: 'SIGNED', label: 'Signed release' }, { value: 'LATER', label: 'Later' }]} />
              {method === 'APP' && (
                <Field label="Client's email" htmlFor="pf-client-email" hint="They get a request in Vela Muse and decide.">
                  <input id="pf-client-email" className="input" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                </Field>
              )}
              {method === 'SIGNED' && (
                <>
                  <Field label="Client's name, as on the release" htmlFor="pf-client-name">
                    <input id="pf-client-name" className="input" maxLength={160} value={clientName} onChange={(e) => setClientName(e.target.value)} />
                  </Field>
                  <label className="row small" style={{ gap: 8 }}>
                    <input type="checkbox" checked={releaseOk} onChange={(e) => setReleaseOk(e.target.checked)} />
                    The client signed a photo release, and the business keeps it.
                  </label>
                </>
              )}
              {method === 'LATER' && <p className="tiny muted">It stays private until the client agrees.</p>}
            </div>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function FromPractice({ open, onClose, used }: { open: boolean; onClose: () => void; used: Set<number> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['academy', 'my-practice'], queryFn: () => api.get<Practice[]>('/academy/my/practice'), enabled: open });
  const add = useMutation({
    mutationFn: (id: number) => api.post<Work>(`/portfolio/from-practice/${id}`, {}),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); toast('Added to your portfolio'); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open={open} onClose={onClose} title="Add from my practice" actions={<button className="btn btn-ghost" onClick={onClose}>Done</button>}>
      <Load q={q}>{(list) => list.length === 0 ? <Empty title="No practice yet" message="Practice you send your instructor shows here." /> : (
        <div className="list">
          {list.map((p) => (
            <div className="list-row" key={p.id}>
              <div style={{ minWidth: 0 }}>
                <p className="bold">{p.title || 'Practice'}</p>
                <p className="tiny muted">{p.grade ? `Graded ${p.grade} of 5` : p.status === 'SUBMITTED' ? 'Waiting for a grade' : p.status}</p>
              </div>
              {used.has(p.id) ? <Pill tone="ok">Added</Pill>
                : <button className="btn btn-ghost btn-sm" disabled={add.isPending} onClick={() => add.mutate(p.id)}><Plus size={16} /> Add</button>}
            </div>
          ))}
        </div>
      )}</Load>
    </Modal>
  );
}

// ------------------------------------------------------------------ pages

/** Students, stylists and managers: profile, specialties, share link and work. */
export function MyPortfolioPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<MyPortfolio>('/portfolio/me') });
  const [editing, setEditing] = useState<Work | null | 'new'>(null);
  const [practice, setPractice] = useState(false);
  const [removing, setRemoving] = useState<Work | null>(null);
  const del = useMutation({
    mutationFn: (id: number) => api.del(`/portfolio/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); toast('Removed'); setRemoving(null); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div className="growth">
      <PageHeader eyebrow="Profile" title="My portfolio"
        sub="Your specialties, a link to share your work, and the photos and videos you're proud of."
        actions={<button className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={18} /> Add work</button>} />
      <Load q={q}>{(me) => (
        <div className="stack">
          <div className="grid-2 growth-top">
            <Section title="Profile and specialties"><ProfileCard me={me} key={me.userId + (me.specialties.join('|'))} /></Section>
            <Section title="Share my portfolio"><ShareCard me={me} /></Section>
          </div>
          <Section title="My work" count={me.items.length}
            action={me.student ? <button className="btn btn-text btn-sm" onClick={() => setPractice(true)}><Images size={16} /> Add from my practice</button> : undefined}>
            {me.items.length === 0 ? (
              <Empty icon={<Images />} title="No work yet" message="Add before-and-after photos, mannequin work or a short video." />
            ) : (
              <div className="pf-grid">
                {me.items.map((w) => (
                  <WorkCard key={w.id} w={w} showPrivacy actions={
                    <div className="row" style={{ gap: 2 }}>
                      <button className="btn btn-text btn-sm" aria-label={`Edit ${w.title}`} onClick={() => setEditing(w)}><Pencil size={16} /></button>
                      <button className="btn btn-text btn-sm" aria-label={`Remove ${w.title}`} onClick={() => setRemoving(w)}><Trash2 size={16} /></button>
                    </div>
                  } />
                ))}
              </div>
            )}
          </Section>
          {editing && <ItemModal item={editing} onClose={() => setEditing(null)} />}
          <FromPractice open={practice} onClose={() => setPractice(false)} used={new Set(me.items.map((i) => i.fromPracticeId).filter((x): x is number => x != null))} />
          <Confirm open={!!removing} title="Remove this work?" message={removing ? `"${removing.title}" leaves your portfolio and your link.` : ''}
            confirm="Remove" danger busy={del.isPending} onConfirm={() => removing && del.mutate(removing.id)} onClose={() => setRemoving(null)} />
        </div>
      )}</Load>
    </div>
  );
}

/** Instructors and managers: one student's or stylist's whole portfolio. */
export function StaffPortfolio() {
  const { userId } = useParams();
  const q = useQuery({ queryKey: ['portfolio', 'user', userId], queryFn: () => api.get<MyPortfolio>(`/portfolio/users/${userId}`) });
  return (
    <div className="growth">
      <button className="btn btn-text btn-sm" onClick={() => history.back()}><ArrowLeft size={16} /> Back</button>
      <Load q={q}>{(p) => (
        <>
          <PageHeader eyebrow="Portfolio" title={p.fullName} sub={p.bio ?? undefined} />
          {p.specialties.length > 0 && <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>{p.specialties.map((s) => <Pill key={s}>{s}</Pill>)}</div>}
          {p.items.length === 0 ? <Empty icon={<Images />} title="No work yet" /> : (
            <div className="pf-grid">{p.items.map((w) => <WorkCard key={w.id} w={w} showPrivacy />)}</div>
          )}
        </>
      )}</Load>
    </div>
  );
}

/** The page behind a share link: no sign-in. */
export function PublicPortfolio() {
  const { token } = useParams();
  const q = useQuery({ queryKey: ['public-portfolio', token], queryFn: () => api.get<ProProfile>(`/public/portfolio/${token}`, { auth: false }), retry: false });
  return (
    <main className="growth pf-public">
      <Load q={q}>{(p) => (
        <>
          <header className="pf-public-head">
            {p.avatarUrl ? <img src={serverUrl(p.avatarUrl)} alt="" className="pf-avatar" /> : null}
            <div>
              <p className="tiny bold muted" style={{ letterSpacing: '.08em', textTransform: 'uppercase' }}>Portfolio</p>
              <h1>{p.fullName}</h1>
              <p className="small muted">{p.student ? 'Student' : 'Stylist'}{p.salonName ? ` at ${p.salonName}` : ''}</p>
            </div>
          </header>
          {p.bio && <p style={{ marginBottom: 12, whiteSpace: 'pre-line' }}>{p.bio}</p>}
          {p.specialties.length > 0 && <div className="row wrap" style={{ gap: 6, marginBottom: 16 }}>{p.specialties.map((s) => <Pill key={s}>{s}</Pill>)}</div>}
          {(p.work ?? []).length === 0 ? <Empty icon={<Images />} title="Nothing shown yet" /> : (
            <div className="pf-grid">{(p.work ?? []).map((w) => <WorkCard key={w.id} w={w} />)}</div>
          )}
          <p className="tiny muted" style={{ marginTop: 24 }}>Shared with Vela Muse. Photos of clients are shown with their permission.</p>
        </>
      )}</Load>
    </main>
  );
}
