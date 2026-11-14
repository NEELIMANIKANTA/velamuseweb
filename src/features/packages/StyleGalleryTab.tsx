// Home & packages → "Style gallery": looks clients browse and save to their inspiration board. Admins set looks
// for every studio or one; managers add their studio's looks and see the every-studio ones read-only.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Link2, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { errorText } from '@/lib/api';
import { Banner, Confirm, Empty, ErrorState, Field, Modal, Pill, Section, Spinner, Switch, useToast } from '@/components/ui';
import {
  IQK, STYLE_AUDIENCES, STYLE_CATEGORIES, STYLE_LENGTHS, inspoApi, lookMeta, lookSrc, type Look, type LookInput,
} from '@/features/client/inspirationApi';
import { InsPicture } from '@/features/client/InspirationParts';
import { studioLabel } from './shared';
import { PicturePicker, StudioField } from './pickers';
import type { Ctx } from './HomeContent';
import '@/features/client/inspiration.css';

function lookBody(l: Look, over: Partial<Look> = {}): LookInput {
  const x = { ...l, ...over };
  return {
    salonId: x.salonId, title: x.title, imageUrl: x.imageUrl ?? '', category: x.category, audience: x.audience, length: x.length || 'Any',
    tags: (x.tags ?? []).join(', '), description: x.description ?? null, active: x.active, sortOrder: x.sortOrder,
  };
}

export function StylesTab({ ctx }: { ctx: Ctx }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: IQK.manage(ctx.filter), queryFn: () => inspoApi.manage(ctx.filter) });
  const [editing, setEditing] = useState<Look | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Look | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['styles'] });
  const toggle = useMutation({
    mutationFn: (l: Look) => inspoApi.update(l.id, lookBody(l, { active: !l.active })),
    onSuccess: (l) => {
      refresh();
      toast(l.active ? `"${l.title}" is showing again.` : `"${l.title}" is hidden from clients.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: (l: Look) => inspoApi.remove(l.id),
    onSuccess: () => {
      setDeleting(null);
      refresh();
      qc.invalidateQueries({ queryKey: IQK.board });
      toast('Look deleted.');
    },
    onError: (e) => {
      setDeleting(null);
      toast(errorText(e), true);
    },
  });

  const list = [...(q.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const newButton = <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> New look</button>;
  const saved = deleting?.savedByClients ?? 0;

  return (
    <>
      <Section title="Looks" count={q.data ? list.length : undefined} action={newButton}>
        {q.isLoading ? <Spinner /> : q.error ? (
          <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
        ) : list.length === 0 ? (
          <Empty
            icon={<Sparkles size={40} />}
            title="No looks yet"
            message="Looks show in the style gallery. Clients browse them, save the ones they love to their board, and stylists see the board at the consultation."
            action={newButton}
          />
        ) : (
          <>
            <p className="small muted" style={{ marginBottom: 10 }}>Clients see the looks that are showing, lowest order number first.</p>
            <div className="ins-grid">
              {list.map((l) => {
                const editable = l.canEdit !== false;
                return (
                  <div key={l.id} className="ins-card">
                    <div className="ins-open" style={{ cursor: 'default' }}>
                      <InsPicture src={lookSrc(l.imageUrl)} alt={`${l.title} picture`} />
                      <span className="ins-badge">{l.active ? <Pill tone="ok">Showing</Pill> : <Pill tone="neutral">Hidden</Pill>}</span>
                      <span className="ins-body">
                        <span className="ins-title">{l.title}</span>
                        <span className="ins-meta">{lookMeta(l)}</span>
                        <span className="ins-meta">{[studioLabel(l), `Order ${l.sortOrder}`].join(' · ')}</span>
                        {(l.savedByClients ?? 0) > 0 && <span className="ins-meta">On {l.savedByClients} client board{l.savedByClients === 1 ? '' : 's'}</span>}
                        {!editable && <span style={{ marginTop: 4 }}><Pill tone="neutral">Set by Vela Muse</Pill></span>}
                      </span>
                    </div>
                    {editable && (
                      <div className="ins-acts">
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(l)} aria-label={`Edit ${l.title}`}><Pencil size={15} /> Edit</button>
                        <button className="btn btn-text btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(l)} aria-label={`${l.active ? 'Hide' : 'Show'} ${l.title}`}>
                          {l.active ? <><EyeOff size={15} /> Hide</> : <><Eye size={15} /> Show</>}
                        </button>
                        <button className="btn btn-danger-text btn-sm" onClick={() => setDeleting(l)} aria-label={`Delete ${l.title}`}><Trash2 size={15} /> Delete</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Section>
      {editing && <LookEditor look={editing === 'new' ? null : editing} ctx={ctx} onClose={() => setEditing(null)} onSaved={refresh} />}
      <Confirm
        open={!!deleting}
        title={deleting ? `Delete "${deleting.title}"?` : ''}
        message={`It's removed from the style gallery and from every client's inspiration board that saved it${saved > 0 ? ` (${saved} client${saved === 1 ? '' : 's'})` : ''}. This can't be undone.`}
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  );
}

const isHttps = (v?: string | null) => !!v && /^https:\/\//i.test(v.trim());

function LookEditor({ look, ctx, onClose, onSaved }: { look: Look | null; ctx: Ctx; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [salonId, setSalonId] = useState<number | null>(look ? look.salonId : ctx.isAdmin ? ctx.filter : ctx.mySalonId);
  const [title, setTitle] = useState(look?.title ?? '');
  const [uploaded, setUploaded] = useState<string | null>(look && !isHttps(look.imageUrl) ? look.imageUrl : null);
  const [link, setLink] = useState(look && isHttps(look.imageUrl) ? look.imageUrl ?? '' : '');
  const [category, setCategory] = useState(look?.category ?? STYLE_CATEGORIES[0]);
  const [audience, setAudience] = useState<string>(look?.audience ?? 'Women');
  const [length, setLength] = useState(look?.length || 'Any');
  const [tags, setTags] = useState((look?.tags ?? []).join(', '));
  const [description, setDescription] = useState(look?.description ?? '');
  const [active, setActive] = useState(look?.active ?? true);
  const [sortOrder, setSortOrder] = useState(look ? String(look.sortOrder) : '10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imageUrl = link.trim() || uploaded;

  const save = useMutation({
    mutationFn: () => {
      const body: LookInput = {
        salonId: ctx.isAdmin ? salonId : ctx.mySalonId,
        title: title.trim(),
        imageUrl: imageUrl ?? '',
        category,
        audience,
        length,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean).join(', '),
        description: description.trim() || null,
        active,
        sortOrder: Number(sortOrder) || 0,
      };
      return look ? inspoApi.update(look.id, body) : inspoApi.create(body);
    },
    onSuccess: (l) => {
      onSaved();
      toast(look ? 'Look saved.' : `"${l.title}" added to the style gallery.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  function submit() {
    setError(null);
    if (!title.trim()) return setError('Give the look a name.');
    if (link.trim() && !isHttps(link)) return setError('Paste a picture link that starts with https://');
    if (!imageUrl) return setError('Add a picture of the look: upload one or paste a link.');
    save.mutate();
  }

  const options = (list: string[], value: string) => (value && !list.includes(value) ? [...list, value] : list);

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={look ? 'Edit look' : 'New look'}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending || busy} onClick={submit}>{save.isPending ? 'Saving…' : look ? 'Save look' : 'Add look'}</button>
        </>
      }
    >
      <div className="pk-editor">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {ctx.isAdmin ? (
            <StudioField id="lk-studio" value={salonId} salons={ctx.salons} hint="All studios = in every studio's gallery." onChange={setSalonId} />
          ) : (
            <p className="small muted">Shown in your studio's style gallery.</p>
          )}
          <Field label="Name" htmlFor="lk-title" hint={`${title.length}/80`}>
            <input id="lk-title" className="input" maxLength={80} placeholder="e.g. Soft caramel balayage" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <PicturePicker value={uploaded} onChange={(u) => { setUploaded(u); if (u) setLink(''); }} onBusy={setBusy} />
          <Field label="Or paste a picture link" htmlFor="lk-link" hint="Must start with https://. Leave empty when you upload a picture.">
            <div className="row" style={{ gap: 8 }}>
              <Link2 size={17} aria-hidden="true" color="var(--muted)" />
              <input id="lk-link" className="input grow" type="url" inputMode="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
          </Field>
          <div className="pk-two">
            <Field label="Category" htmlFor="lk-cat">
              <select id="lk-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                {options(STYLE_CATEGORIES, category).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Who it's for" htmlFor="lk-aud">
              <select id="lk-aud" className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {options(STYLE_AUDIENCES, audience).map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </Field>
          </div>
          <div className="pk-two">
            <Field label="Length" htmlFor="lk-len">
              <select id="lk-len" className="select" value={length} onChange={(e) => setLength(e.target.value)}>
                {options(STYLE_LENGTHS, length).map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </Field>
            <Field label="Order" htmlFor="lk-order" hint="Lower numbers show first">
              <input id="lk-order" className="input" type="number" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </Field>
          </div>
          <Field label="Search words (optional)" htmlFor="lk-tags" hint="Separate with commas, e.g. bob, blunt, low maintenance">
            <input id="lk-tags" className="input" maxLength={300} value={tags} onChange={(e) => setTags(e.target.value)} />
          </Field>
          <Field label="Description (optional)" htmlFor="lk-desc" hint={`${description.length}/400`}>
            <textarea id="lk-desc" className="textarea" rows={3} maxLength={400} placeholder="What makes this look, and who it suits" value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <div className="row" style={{ gap: 10 }}>
            <Switch label="Show this look" checked={active} onChange={setActive} />
            <span className="small">{active ? 'Shown in the style gallery' : 'Hidden from clients'}</span>
          </div>
          {error && <Banner tone="danger"><span>{error}</span></Banner>}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
        <div className="pk-preview" aria-label="Preview">
          <p className="cl-label" style={{ margin: 0 }}>Preview</p>
          <div className="ins-card" style={{ maxWidth: 200 }}>
            <div className="ins-open" style={{ cursor: 'default' }}>
              <InsPicture src={lookSrc(imageUrl)} alt="" />
              <span className="ins-body">
                <span className="ins-title">{title.trim() || 'Look name'}</span>
                <span className="ins-meta">{lookMeta({ category, audience, length })}</span>
              </span>
            </div>
          </div>
          <p className="tiny muted">How the look shows in the gallery. Clients tap it to see it big and save it to their board.</p>
        </div>
      </div>
    </Modal>
  );
}
