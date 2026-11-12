import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Eye, EyeOff, Gift, ImageOff, Images, Minus, Pencil, Plus, Search, Ticket, Trash2, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { minutesLabel, today, usd, ymd } from '@/lib/format';
import type { Salon, Service, User } from '@/lib/types';
import {
  Avatar, Banner, Card, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Segmented, Spinner, Switch, Thumb, useToast,
} from '@/components/ui';
import { priceOf } from '@/features/client/shared';
import {
  PQK, PackageCard, SlideView, buttonLabel, dayLabel, kindLabel, purchaseStatus, safeUrl, studioLabel, validLabel,
} from './shared';
import type { Holder, LinkType, PackageKind, Pkg, Slide } from './types';

type Tab = 'carousel' | 'packages';

/** Admin + manager "Home & packages": the picture slides at the top of Home and the service packages clients can book or buy. */
export default function HomeContent() {
  const { user } = useAuth();
  const isAdmin = user?.activeRole === 'ROLE_ADMIN';
  const mySalonId = isAdmin ? null : user?.salonId ?? null;
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'packages' ? 'packages' : 'carousel';
  // Admin only: null = every studio's items, else one studio (plus the every-studio ones).
  const [filter, setFilter] = useState<number | null>(null);
  const salons = useQuery({ queryKey: ['staff', 'salons'], queryFn: () => api.get<Salon[]>('/catalog/salons'), enabled: isAdmin });

  if (!user) return null;
  if (!isAdmin && mySalonId == null) {
    return <Empty title="No studio yet" message="You need to belong to a studio to set up its Home page and packages." />;
  }
  const setTab = (t: Tab) => {
    const next = new URLSearchParams(params);
    if (t === 'packages') next.set('tab', 'packages');
    else next.delete('tab');
    setParams(next, { replace: true });
  };
  const ctx: Ctx = { isAdmin, mySalonId, filter, salons: salons.data ?? [] };

  return (
    <div style={{ maxWidth: 1180 }}>
      <PageHeader
        eyebrow={isAdmin ? 'All studios' : user.salonName ?? 'Your studio'}
        title="Home & packages"
        sub={isAdmin
          ? "Picture slides at the top of clients' Home, and service packages they can book or buy. Choose one studio or all studios for each."
          : "Picture slides at the top of your clients' Home, and service packages they can book or buy at your studio."}
      />
      <div className="row wrap between pk-tabs" style={{ gap: 10 }}>
        <Segmented<Tab>
          label="Show"
          value={tab}
          onChange={setTab}
          options={[{ value: 'carousel', label: 'Carousel' }, { value: 'packages', label: 'Packages' }]}
        />
        {isAdmin && (
          <label className="row small" style={{ gap: 8 }} htmlFor="hc-filter">
            <span className="muted">Studio</span>
            <select id="hc-filter" className="select" style={{ width: 'auto', minHeight: 40, maxWidth: '100%' }} value={filter ?? ''}
              onChange={(e) => setFilter(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Every studio</option>
              {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {tab === 'carousel' ? <SlidesTab ctx={ctx} /> : <PackagesTab ctx={ctx} />}
    </div>
  );
}

interface Ctx {
  isAdmin: boolean;
  mySalonId: number | null;
  filter: number | null;
  salons: Salon[];
}

const qs = (salonId: number | null) => (salonId != null ? `?salonId=${salonId}` : '');

function useManagedPackages(salonId: number | null) {
  return useQuery({ queryKey: PQK.packages(salonId), queryFn: () => api.get<Pkg[]>(`/packages/manage${qs(salonId)}`) });
}

/** Services that can go in a slide or package for a studio (null = every-studio services only). */
function usePickableServices(salonId: number | null) {
  return useQuery({
    queryKey: ['content', 'services', salonId],
    queryFn: () => api.get<Service[]>(`/catalog/services${qs(salonId)}`),
    select: (list) =>
      list
        .filter((s) => s.active && s.stylistId == null && (salonId == null ? s.salonId == null : s.salonId == null || s.salonId === salonId))
        .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
  });
}

/** Studio picker for admins: "All studios" or one. */
function StudioField({ value, onChange, salons, id, hint }: { value: number | null; onChange: (v: number | null) => void; salons: Salon[]; id: string; hint: string }) {
  return (
    <Field label="Studio" htmlFor={id} hint={hint}>
      <select id={id} className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">All studios</option>
        {salons.map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
      </select>
    </Field>
  );
}

/** Picture upload with a preview (JPEG, PNG or WebP up to 5 MB). */
function PicturePicker({ value, onChange, onBusy, label = 'Picture' }: { value: string | null; onChange: (url: string | null) => void; onBusy: (b: boolean) => void; label?: string }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  async function upload(f: File) {
    if (f.size > 5 * 1024 * 1024) return toast('This picture is larger than 5 MB. Please pick a smaller one.', true);
    const form = new FormData();
    form.append('file', f);
    setUploading(true);
    onBusy(true);
    try {
      const r = await api.upload<{ url: string }>('/catalog/images', form);
      onChange(r.url);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="pk-photo-pick">
        <Thumb url={value} w={120} h={72} label={value ? 'Picture' : undefined} />
        <div className="stack" style={{ gap: 6 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => file.current?.click()}>
              <Camera size={16} /> {uploading ? 'Uploading…' : value ? 'Change picture' : 'Add picture'}
            </button>
            {value && <button type="button" className="btn btn-text btn-sm" onClick={() => onChange(null)}><ImageOff size={16} /> Remove</button>}
          </div>
          <span className="tiny muted">JPEG, PNG or WebP, up to 5 MB. Wide pictures look best.</span>
        </div>
      </div>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void upload(f);
      }} />
    </div>
  );
}

// ================================================================== carousel

const LINKS: { value: LinkType; label: string }[] = [
  { value: 'NONE', label: 'Nothing (no button)' },
  { value: 'SERVICE', label: 'A service' },
  { value: 'PACKAGE', label: 'A package' },
  { value: 'MEMBERSHIP', label: 'Membership page' },
  { value: 'BOOK', label: 'Book a visit' },
  { value: 'URL', label: 'A web link' },
];

function slideBody(s: Slide, over: Partial<Slide> = {}) {
  const x = { ...s, ...over };
  return {
    salonId: x.salonId, title: x.title, subtitle: x.subtitle ?? null, imageUrl: x.imageUrl ?? null, buttonText: x.buttonText ?? null,
    linkType: x.linkType, linkValue: x.linkValue ?? null, startsOn: x.startsOn ?? null, endsOn: x.endsOn ?? null, active: x.active, sortOrder: x.sortOrder,
  };
}

function slideState(s: Slide): { label: string; tone: 'ok' | 'info' | 'neutral' } {
  if (!s.active) return { label: 'Hidden', tone: 'neutral' };
  if (s.showingNow) return { label: 'Showing now', tone: 'ok' };
  if (s.startsOn && s.startsOn > ymd(today())) return { label: 'Scheduled', tone: 'info' };
  return { label: 'Ended', tone: 'neutral' };
}

function windowLabel(s: Pick<Slide, 'startsOn' | 'endsOn'>): string {
  if (s.startsOn && s.endsOn) return `${dayLabel(s.startsOn)} – ${dayLabel(s.endsOn)}`;
  if (s.startsOn) return `From ${dayLabel(s.startsOn)}`;
  if (s.endsOn) return `Until ${dayLabel(s.endsOn)}`;
  return 'No end date';
}

function SlidesTab({ ctx }: { ctx: Ctx }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: PQK.banners(ctx.filter), queryFn: () => api.get<Slide[]>(`/home/banners${qs(ctx.filter)}`) });
  const services = useQuery({ queryKey: ['content', 'services', 'all'], queryFn: () => api.get<Service[]>('/catalog/services') });
  const pkgs = useManagedPackages(ctx.filter);
  const [editing, setEditing] = useState<Slide | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Slide | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['content', 'banners'] });
    qc.invalidateQueries({ queryKey: ['public', 'home'] });
  };
  const toggle = useMutation({
    mutationFn: (s: Slide) => api.put<Slide>(`/home/banners/${s.id}`, slideBody(s, { active: !s.active })),
    onSuccess: (s) => {
      refresh();
      toast(s.active ? `"${s.title}" is showing again.` : `"${s.title}" is hidden.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: (s: Slide) => api.del(`/home/banners/${s.id}`),
    onSuccess: () => {
      setDeleting(null);
      refresh();
      toast('Slide deleted.');
    },
    onError: (e) => {
      setDeleting(null);
      toast(errorText(e), true);
    },
  });

  const list = [...(q.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const opens = (s: Slide): string => {
    switch (s.linkType) {
      case 'SERVICE':
        return `Opens ${services.data?.find((x) => String(x.id) === s.linkValue)?.name ?? 'a service'}`;
      case 'PACKAGE':
        return `Opens ${pkgs.data?.find((x) => String(x.id) === s.linkValue)?.name ?? 'a package'}`;
      case 'MEMBERSHIP':
        return 'Opens Membership';
      case 'BOOK':
        return 'Opens booking';
      case 'URL':
        return `Opens ${s.linkValue?.replace(/^https:\/\//, '') ?? 'a web link'}`;
      default:
        return 'No button';
    }
  };
  const newButton = <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> New slide</button>;

  return (
    <>
      <Section title="Slides" count={q.data ? list.length : undefined} action={newButton}>
        {q.isLoading ? <Spinner /> : q.error ? (
          <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
        ) : list.length === 0 ? (
          <Empty
            icon={<Images size={40} />}
            title="No slides yet"
            message="Slides show at the top of Home with a picture, a short message and a button. For example: a new service, a package or a holiday offer."
            action={newButton}
          />
        ) : (
          <Card>
            <p className="small muted" style={{ marginBottom: 4 }}>Clients see the slides that are showing now, lowest order number first.</p>
            {list.map((s) => {
              const st = slideState(s);
              const editable = s.canEdit !== false;
              return (
                <div key={s.id} className="pk-list-row">
                  <Thumb url={s.imageUrl} w={104} h={64} radius={12} label={s.imageUrl ? `${s.title} picture` : undefined} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p className="bold" style={{ overflowWrap: 'anywhere' }}>{s.title}</p>
                    {s.subtitle && <p className="small muted ellipsis">{s.subtitle}</p>}
                    <p className="tiny muted" style={{ marginTop: 2 }}>
                      {[studioLabel(s), windowLabel(s), opens(s), `Order ${s.sortOrder}`].join(' · ')}
                    </p>
                    <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                      <Pill tone={st.tone}>{st.label}</Pill>
                      {!editable && <Pill tone="neutral">Set by Vela Muse</Pill>}
                    </div>
                  </div>
                  {editable && (
                    <div className="acts">
                      <button className="btn btn-ghost btn-sm" onClick={() => setEditing(s)}><Pencil size={15} /> Edit</button>
                      <button className="btn btn-text btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(s)}>
                        {s.active ? <><EyeOff size={15} /> Hide</> : <><Eye size={15} /> Show</>}
                      </button>
                      <button className="btn btn-danger-text btn-sm" onClick={() => setDeleting(s)} aria-label={`Delete ${s.title}`}><Trash2 size={15} /> Delete</button>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </Section>
      {editing && <SlideEditor slide={editing === 'new' ? null : editing} ctx={ctx} onClose={() => setEditing(null)} onSaved={refresh} />}
      <Confirm
        open={!!deleting}
        title={deleting ? `Delete "${deleting.title}"?` : ''}
        message="It's removed from Home right away. This can't be undone."
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  );
}

function SlideEditor({ slide, ctx, onClose, onSaved }: { slide: Slide | null; ctx: Ctx; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [salonId, setSalonId] = useState<number | null>(slide ? slide.salonId : ctx.isAdmin ? ctx.filter : ctx.mySalonId);
  const [title, setTitle] = useState(slide?.title ?? '');
  const [subtitle, setSubtitle] = useState(slide?.subtitle ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(slide?.imageUrl ?? null);
  const [buttonText, setButtonText] = useState(slide?.buttonText ?? '');
  const [linkType, setLinkType] = useState<LinkType>(slide?.linkType ?? 'NONE');
  const [linkValue, setLinkValue] = useState(slide?.linkValue ?? '');
  const [startsOn, setStartsOn] = useState(slide?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(slide?.endsOn ?? '');
  const [active, setActive] = useState(slide?.active ?? true);
  const [sortOrder, setSortOrder] = useState(slide ? String(slide.sortOrder) : '10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const studio = ctx.isAdmin ? salonId : ctx.mySalonId;
  const services = usePickableServices(studio);
  const pkgs = useManagedPackages(studio);
  const pickPkgs = (pkgs.data ?? []).filter((p) => p.active && (p.salonId == null || p.salonId === studio));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        salonId: ctx.isAdmin ? salonId : ctx.mySalonId,
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        imageUrl,
        buttonText: linkType === 'NONE' ? null : buttonText.trim() || null,
        linkType,
        linkValue: linkType === 'SERVICE' || linkType === 'PACKAGE' || linkType === 'URL' ? linkValue.trim() || null : null,
        startsOn: startsOn || null,
        endsOn: endsOn || null,
        active,
        sortOrder: Number(sortOrder) || 0,
      };
      return slide ? api.put<Slide>(`/home/banners/${slide.id}`, body) : api.post<Slide>('/home/banners', body);
    },
    onSuccess: (s) => {
      onSaved();
      toast(slide ? 'Slide saved.' : `"${s.title}" added to Home.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  function submit() {
    setError(null);
    if (!title.trim()) return setError('Give the slide a title.');
    if (linkType === 'SERVICE' && !linkValue) return setError('Choose the service the button opens.');
    if (linkType === 'PACKAGE' && !linkValue) return setError('Choose the package the button opens.');
    if (linkType === 'URL' && !safeUrl(linkValue)) return setError('Enter a web link that starts with https://');
    if (startsOn && endsOn && endsOn < startsOn) return setError('The end date is before the start date.');
    save.mutate();
  }

  const preview = { title, subtitle: subtitle || null, imageUrl, buttonText: buttonText || null, linkType, linkValue };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={slide ? 'Edit slide' : 'New slide'}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending || busy} onClick={submit}>{save.isPending ? 'Saving…' : slide ? 'Save slide' : 'Add slide'}</button>
        </>
      }
    >
      <div className="pk-editor">
        <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          {ctx.isAdmin ? (
            <StudioField id="sl-studio" value={salonId} salons={ctx.salons} hint="All studios = shown on every studio's Home."
              onChange={(v) => { setSalonId(v); if (linkType === 'SERVICE' || linkType === 'PACKAGE') setLinkValue(''); }} />
          ) : (
            <p className="small muted">Shown on your studio's Home.</p>
          )}
          <Field label="Title" htmlFor="sl-title" hint={`${title.length}/80`}>
            <input id="sl-title" className="input" maxLength={80} placeholder="e.g. New: Gloss bar" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Text (optional)" htmlFor="sl-sub" hint={`${subtitle.length}/200`}>
            <textarea id="sl-sub" className="textarea" rows={2} maxLength={200} placeholder="One or two short lines" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
          </Field>
          <PicturePicker value={imageUrl} onChange={setImageUrl} onBusy={setBusy} />
          <div className="pk-two">
            <Field label="Button opens" htmlFor="sl-link">
              <select id="sl-link" className="select" value={linkType} onChange={(e) => { setLinkType(e.target.value as LinkType); setLinkValue(''); }}>
                {LINKS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </Field>
            {linkType !== 'NONE' && (
              <Field label="Button text" htmlFor="sl-btn" hint={`Blank for "${buttonLabel({ linkType, buttonText: '' })}"`}>
                <input id="sl-btn" className="input" maxLength={30} value={buttonText} onChange={(e) => setButtonText(e.target.value)} />
              </Field>
            )}
          </div>
          {linkType === 'SERVICE' && (
            <Field label="Service" htmlFor="sl-svc">
              {services.isLoading ? <Spinner /> : (
                <select id="sl-svc" className="select" value={linkValue} onChange={(e) => setLinkValue(e.target.value)}>
                  <option value="">Choose a service</option>
                  {(services.data ?? []).map((s) => <option key={s.id} value={String(s.id)}>{s.name} · {usd(priceOf(s))}</option>)}
                </select>
              )}
            </Field>
          )}
          {linkType === 'PACKAGE' && (
            <Field label="Package" htmlFor="sl-pkg" hint={pickPkgs.length ? undefined : 'No packages yet. Add one under Packages first.'}>
              <select id="sl-pkg" className="select" value={linkValue} onChange={(e) => setLinkValue(e.target.value)}>
                <option value="">Choose a package</option>
                {pickPkgs.map((p) => <option key={p.id} value={String(p.id)}>{p.name} · {usd(p.price)}</option>)}
              </select>
            </Field>
          )}
          {linkType === 'URL' && (
            <Field label="Web link" htmlFor="sl-url" hint="Opens in a new tab. Must start with https://">
              <input id="sl-url" className="input" type="url" inputMode="url" maxLength={500} placeholder="https://" value={linkValue} onChange={(e) => setLinkValue(e.target.value)} />
            </Field>
          )}
          <div className="pk-two">
            <Field label="Show from (optional)" htmlFor="sl-from" hint="Blank = right away">
              <input id="sl-from" className="input" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </Field>
            <Field label="Show until (optional)" htmlFor="sl-until" hint="Blank = no end date">
              <input id="sl-until" className="input" type="date" min={startsOn || undefined} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </Field>
          </div>
          <div className="pk-two">
            <div className="row" style={{ gap: 10 }}>
              <Switch label="Show this slide" checked={active} onChange={setActive} />
              <span className="small">{active ? 'Shown on Home' : 'Hidden'}</span>
            </div>
            <Field label="Order" htmlFor="sl-order" hint="Lower numbers show first">
              <input id="sl-order" className="input" type="number" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
            </Field>
          </div>
          {error && <Banner tone="danger"><span>{error}</span></Banner>}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
        <div className="pk-preview" aria-label="Preview">
          <p className="cl-label" style={{ margin: 0 }}>Preview</p>
          <SlideView slide={preview} preview />
          <p className="tiny muted">How it looks at the top of Home. Text sits on a dark shade so it's easy to read on any picture.</p>
        </div>
      </div>
    </Modal>
  );
}

// ================================================================== packages

function pkgBody(p: Pkg, over: Partial<Pkg> = {}) {
  const x = { ...p, ...over };
  return {
    salonId: x.salonId, name: x.name, description: x.description ?? null, imageUrl: x.imageUrl ?? null, kind: x.kind,
    items: x.items.map((i) => ({ serviceId: i.serviceId, quantity: i.quantity })), price: x.price,
    validDays: x.kind === 'PREPAID' ? x.validDays ?? null : null, active: x.active, sortOrder: x.sortOrder,
  };
}

function PackagesTab({ ctx }: { ctx: Ctx }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useManagedPackages(ctx.filter);
  const [editing, setEditing] = useState<Pkg | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Pkg | null>(null);
  const [giving, setGiving] = useState<Pkg | null>(null);
  const [holders, setHolders] = useState<Pkg | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['content'] });
    qc.invalidateQueries({ queryKey: ['public'] });
  };
  const toggle = useMutation({
    mutationFn: (p: Pkg) => api.put<Pkg>(`/packages/${p.id}`, pkgBody(p, { active: !p.active })),
    onSuccess: (p) => {
      refresh();
      toast(p.active ? `${p.name} is showing again.` : `${p.name} is hidden. People who have it can still use it.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: (p: Pkg) => api.del<{ deleted?: boolean; hidden?: boolean; message?: string } | null>(`/packages/${p.id}`),
    onSuccess: (d) => {
      setDeleting(null);
      refresh();
      toast(d?.message || 'Package deleted.');
    },
    onError: (e) => {
      setDeleting(null);
      toast(errorText(e), true);
    },
  });

  const list = [...(q.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const newButton = <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> New package</button>;

  return (
    <>
      <Banner tone="info">
        <span>
          <b>One visit</b>: several services in one appointment for one price. <b>Set of visits</b>: clients pay upfront (for example 5 blowouts) and book each
          visit for free. Clients buy sets of visits by card through the studio's Stripe, or you can give one to a client who paid at the desk.
        </span>
      </Banner>
      <div style={{ marginTop: 16 }}>
        <Section title="Packages" count={q.data ? list.length : undefined} action={newButton}>
          {q.isLoading ? <Spinner /> : q.error ? (
            <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
          ) : list.length === 0 ? (
            <Empty icon={<Ticket size={40} />} title="No packages yet" message="For example: a Glow Day with three services in one visit, or 5 blowouts paid upfront." action={newButton} />
          ) : (
            <div className="pk-manage-grid">
              {list.map((p) => {
                const editable = p.canEdit !== false;
                const prepaid = p.kind === 'PREPAID';
                return (
                  <PackageCard
                    key={p.id}
                    p={p}
                    footer={
                      <>
                        <div style={{ padding: '0 14px 10px' }}>
                          <p className="tiny muted">
                            {[studioLabel(p), `Order ${p.sortOrder}`,
                              prepaid && p.purchases != null ? `${p.purchases} ${p.purchases === 1 ? 'person has' : 'people have'} it` : null].filter(Boolean).join(' · ')}
                          </p>
                          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                            {!p.active && <Pill tone="neutral">Hidden</Pill>}
                            {p.available === false && <Pill tone="warn">A service isn't offered</Pill>}
                            {prepaid && p.active && <Pill tone={p.canBuyOnline ? 'ok' : 'warn'}>{p.canBuyOnline ? 'Sold online' : 'Desk only (no Stripe)'}</Pill>}
                            {!editable && <Pill tone="neutral">Set by Vela Muse</Pill>}
                          </div>
                        </div>
                        {editable && (
                          <div className="acts">
                            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}><Pencil size={15} /> Edit</button>
                            {prepaid && <button className="btn btn-text btn-sm" onClick={() => setGiving(p)}><Gift size={15} /> Give to a client</button>}
                            {prepaid && (
                              <button className="btn btn-text btn-sm" onClick={() => setHolders(p)}><Users size={15} /> Who has it{p.purchases ? ` (${p.purchases})` : ''}</button>
                            )}
                            <button className="btn btn-text btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(p)}>
                              {p.active ? <><EyeOff size={15} /> Hide</> : <><Eye size={15} /> Show</>}
                            </button>
                            <button className="btn btn-danger-text btn-sm" onClick={() => setDeleting(p)}><Trash2 size={15} /> Delete</button>
                          </div>
                        )}
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
        </Section>
      </div>
      {editing && <PackageEditor pkg={editing === 'new' ? null : editing} ctx={ctx} onClose={() => setEditing(null)} onSaved={refresh} />}
      {giving && <GiveDialog pkg={giving} onClose={() => setGiving(null)} onDone={refresh} />}
      {holders && <HoldersDialog pkg={holders} onClose={() => setHolders(null)} onGive={() => { setGiving(holders); setHolders(null); }} />}
      <Confirm
        open={!!deleting}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        message="If anyone has bought or been given it, it's hidden instead so they can still use their visits. Otherwise it's deleted for good."
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  );
}

interface PickRow {
  id: number;
  name: string;
  category?: string | null;
  price: number;
  minutes: number;
  missing?: boolean;
}

function PackageEditor({ pkg, ctx, onClose, onSaved }: { pkg: Pkg | null; ctx: Ctx; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<PackageKind>(pkg?.kind ?? 'BUNDLE');
  const [salonId, setSalonId] = useState<number | null>(pkg ? pkg.salonId : ctx.isAdmin ? ctx.filter : ctx.mySalonId);
  const [name, setName] = useState(pkg?.name ?? '');
  const [description, setDescription] = useState(pkg?.description ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(pkg?.imageUrl ?? null);
  const [qty, setQty] = useState<Record<number, number>>(() => Object.fromEntries((pkg?.items ?? []).map((i) => [i.serviceId, i.quantity || 1])));
  const [price, setPrice] = useState(pkg ? String(pkg.price) : '');
  const [validDays, setValidDays] = useState(pkg?.validDays ? String(pkg.validDays) : '');
  const [active, setActive] = useState(pkg?.active ?? true);
  const [sortOrder, setSortOrder] = useState(pkg ? String(pkg.sortOrder) : '10');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const one = kind === 'BUNDLE';

  const studio = ctx.isAdmin ? salonId : ctx.mySalonId;
  const services = usePickableServices(studio);
  const rows = useMemo<PickRow[]>(() => {
    const list: PickRow[] = (services.data ?? []).map((s) => ({ id: s.id, name: s.name, category: s.category, price: priceOf(s), minutes: s.durationMinutes }));
    // Services already in the package that aren't on the menu now still show, so they can be taken out.
    for (const it of pkg?.items ?? []) {
      if (!list.some((r) => r.id === it.serviceId)) {
        list.push({ id: it.serviceId, name: it.serviceName, category: it.category, price: it.price ?? 0, minutes: it.durationMinutes ?? 0, missing: true });
      }
    }
    // The package's own services first (the order doesn't change while ticking, so rows don't jump).
    const inPkg = new Set((pkg?.items ?? []).map((i) => i.serviceId));
    return [...list.filter((r) => inPkg.has(r.id)), ...list.filter((r) => !inPkg.has(r.id))];
  }, [services.data, pkg]);
  const chosen = rows.filter((r) => (qty[r.id] ?? 0) > 0);
  const regular = chosen.reduce((s, r) => s + r.price * (one ? 1 : qty[r.id]), 0);
  const minutes = chosen.reduce((s, r) => s + r.minutes, 0);
  const visits = chosen.reduce((s, r) => s + (one ? 1 : qty[r.id]), 0);
  const p = Number(price);
  const term = search.trim().toLowerCase();
  const shown = term ? rows.filter((r) => r.name.toLowerCase().includes(term) || (r.category ?? '').toLowerCase().includes(term) || (qty[r.id] ?? 0) > 0) : rows;

  function setKindKeep(k: PackageKind) {
    setKind(k);
    if (k === 'BUNDLE') setQty((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v > 0).map(([id]) => [id, 1])));
  }
  const setCount = (id: number, n: number) => setQty((x) => ({ ...x, [id]: Math.max(0, Math.min(50, n)) }));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        salonId: ctx.isAdmin ? salonId : ctx.mySalonId,
        name: name.trim(),
        description: description.trim() || null,
        imageUrl,
        kind,
        items: chosen.map((r) => ({ serviceId: r.id, quantity: one ? 1 : qty[r.id] })),
        price: p,
        validDays: one ? null : validDays.trim() ? Number(validDays) : null,
        active,
        sortOrder: Number(sortOrder) || 0,
      };
      return pkg ? api.put<Pkg>(`/packages/${pkg.id}`, body) : api.post<Pkg>('/packages', body);
    },
    onSuccess: (d) => {
      onSaved();
      toast(pkg ? 'Package saved.' : `${d.name} added.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  function submit() {
    setError(null);
    if (!name.trim()) return setError('Give the package a name.');
    if (one && (chosen.length < 2 || chosen.length > 6)) return setError('A one-visit package has 2 to 6 services.');
    if (!one && chosen.length === 0) return setError('Add at least one service.');
    if (!price.trim() || Number.isNaN(p) || p <= 0) return setError('Enter the package price.');
    if (!one && validDays.trim() && (!(Number(validDays) > 0) || !Number.isInteger(Number(validDays)))) return setError('Days to use it must be a whole number, or blank.');
    save.mutate();
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={pkg ? `Edit ${pkg.name}` : 'New package'}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending || busy} onClick={submit}>{save.isPending ? 'Saving…' : pkg ? 'Save package' : 'Add package'}</button>
        </>
      }
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="stack" style={{ gap: 6 }}>
          <div>
            <Segmented<PackageKind>
              label="Package type"
              value={kind}
              onChange={setKindKeep}
              options={[{ value: 'BUNDLE', label: 'One visit' }, { value: 'PREPAID', label: 'Set of visits' }]}
            />
          </div>
          <p className="tiny muted">
            {one
              ? 'Several services booked together as one appointment, for one price. Pick 2 to 6 services.'
              : 'Clients pay upfront for a number of visits, then book each one for free. Choose how many of each service.'}
          </p>
        </div>
        {ctx.isAdmin ? (
          <StudioField id="pk-studio" value={salonId} salons={ctx.salons}
            hint={salonId == null ? 'All studios: only services offered at every studio can be included, and it is paid to Vela Muse.' : "Paid into that studio's own Stripe."}
            onChange={(v) => { setSalonId(v); setQty({}); }} />
        ) : (
          <p className="small muted">Offered at your studio. Clients pay your studio directly.</p>
        )}
        <div className="pk-two">
          <Field label="Name" htmlFor="pk-name">
            <input id="pk-name" className="input" maxLength={80} placeholder={one ? 'e.g. Glow Day' : 'e.g. Blowout Club'} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <PicturePicker value={imageUrl} onChange={setImageUrl} onBusy={setBusy} />
        </div>
        <Field label="Description (optional)" htmlFor="pk-desc">
          <textarea id="pk-desc" className="textarea" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            Services {one ? `(${chosen.length} of 2–6 chosen)` : `(${visits} visit${visits === 1 ? '' : 's'} in total)`}
          </legend>
          {rows.length > 8 && (
            <div className="adm-search" style={{ position: 'relative', marginBottom: 8 }}>
              <label className="sr-only" htmlFor="pk-search">Find a service</label>
              <input id="pk-search" className="input" type="search" placeholder="Find a service" value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: 38 }} />
              <Search size={17} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--soft)' }} />
            </div>
          )}
          {services.isLoading ? <Spinner /> : services.error ? (
            <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(services.error)}</p>
          ) : rows.length === 0 ? (
            <p className="small muted">{studio == null ? 'There are no services offered at every studio yet.' : 'This studio has no services yet.'}</p>
          ) : (
            <ul className="pk-pick" aria-label="Services">
              {shown.map((r) => {
                const n = qty[r.id] ?? 0;
                const meta = [r.category, minutesLabel(r.minutes), usd(r.price), r.missing ? 'not on the menu now' : null].filter(Boolean).join(' · ');
                return (
                  <li key={r.id} className={n > 0 ? 'on' : undefined}>
                    {one ? (
                      <label>
                        <input type="checkbox" checked={n > 0} disabled={n === 0 && chosen.length >= 6} onChange={(e) => setCount(r.id, e.target.checked ? 1 : 0)} />
                        <span style={{ minWidth: 0 }}>
                          <span className="small bold" style={{ display: 'block', overflowWrap: 'anywhere' }}>{r.name}</span>
                          <span className="tiny muted">{meta}</span>
                        </span>
                      </label>
                    ) : (
                      <>
                        <span className="grow" style={{ minWidth: 0 }}>
                          <span className="small bold" style={{ display: 'block', overflowWrap: 'anywhere' }}>{r.name}</span>
                          <span className="tiny muted">{meta}</span>
                        </span>
                        <span className="pk-step">
                          <button type="button" aria-label={`One less ${r.name}`} disabled={n === 0} onClick={() => setCount(r.id, n - 1)}><Minus size={15} /></button>
                          <output aria-live="polite" aria-label={`${r.name} visits`}>{n}</output>
                          <button type="button" aria-label={`One more ${r.name}`} onClick={() => setCount(r.id, n + 1)}><Plus size={15} /></button>
                        </span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>

        <div className="pk-two">
          <Field label="Package price ($)" htmlFor="pk-price">
            <input id="pk-price" className="input" type="number" min={0} step={0.01} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          {!one && (
            <Field label="Days to use it (optional)" htmlFor="pk-days" hint="Counted from the day they buy it. Blank = no end date.">
              <input id="pk-days" className="input" type="number" min={1} inputMode="numeric" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
            </Field>
          )}
        </div>
        {chosen.length > 0 && (
          <p className="pk-live" aria-live="polite">
            <span>Separately <b>{usd(regular)}</b></span>
            {p > 0 && (p < regular ? <span style={{ color: 'var(--ok-text)', fontWeight: 700 }}>Save {usd(regular - p)}</span> : <span style={{ color: 'var(--warn-text)', fontWeight: 700 }}>No saving for clients</span>)}
            {one && minutes > 0 && <span>Total time <b>{minutesLabel(minutes)}</b></span>}
            {!one && <span>{visits} visit{visits === 1 ? '' : 's'}{validDays.trim() && Number(validDays) > 0 ? ` · ${validLabel(Number(validDays)).toLowerCase()}` : ''}</span>}
          </p>
        )}
        <div className="pk-two">
          <div className="row" style={{ gap: 10 }}>
            <Switch label="Show this package to clients" checked={active} onChange={setActive} />
            <span className="small">{active ? 'Shown to clients' : 'Hidden'}</span>
          </div>
          <Field label="Order" htmlFor="pk-order" hint="Lower numbers show first">
            <input id="pk-order" className="input" type="number" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </Field>
        </div>
        {error && <Banner tone="danger"><span>{error}</span></Banner>}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

/** Give a set of visits to a client who paid at the desk (no card payment). */
function GiveDialog({ pkg, onClose, onDone }: { pkg: Pkg; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState<User | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(term.trim()), 300);
    return () => window.clearTimeout(t);
  }, [term]);
  const users = useQuery({
    queryKey: ['content', 'client-search', search],
    queryFn: () => api.get<{ users: User[] }>(`/users?page=0&size=20${search ? `&search=${encodeURIComponent(search)}` : ''}`).then((r) => r.users ?? []),
  });
  const people = (users.data ?? []).filter((u) => u.roles?.includes('ROLE_CLIENT') && u.active !== false && !/@deleted\.invalid$/i.test(u.email ?? ''));
  const give = useMutation({
    mutationFn: () => api.post(`/packages/${pkg.id}/grant`, { userId: person!.userId, note: note.trim() || null }),
    onSuccess: () => {
      onDone();
      toast(`${pkg.name} given to ${person?.fullName}. They can book with it now.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`Give ${pkg.name}`}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!person || give.isPending} onClick={() => { setError(null); give.mutate(); }}>
            {give.isPending ? 'Giving…' : 'Give package'}
          </button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 14 }}>
        For a client who paid at the desk. No card payment is taken. They get {kindLabel(pkg).toLowerCase()} ({validLabel(pkg.validDays).toLowerCase()}).
      </p>
      <div className="stack">
        <div className="field">
          <label htmlFor="gp-person">Client</label>
          {person ? (
            <div className="pk-saved">
              <Avatar name={person.fullName} url={person.avatarUrl} size={30} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold small" style={{ display: 'block' }}>{person.fullName}</span>
                <span className="tiny muted ellipsis" style={{ display: 'block' }}>{person.email}</span>
              </span>
              <button type="button" className="btn btn-text btn-sm" onClick={() => setPerson(null)}>Change</button>
            </div>
          ) : (
            <>
              <div style={{ position: 'relative' }}>
                <input id="gp-person" className="input" type="search" placeholder="Search by name or email" value={term} onChange={(e) => setTerm(e.target.value)} style={{ paddingLeft: 38 }} />
                <Search size={17} aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--soft)' }} />
              </div>
              {users.isLoading ? <Spinner /> : users.error ? (
                <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(users.error)}</p>
              ) : people.length === 0 ? (
                <p className="tiny muted">No clients found.</p>
              ) : (
                <ul className="pk-results" aria-label="Clients">
                  {people.map((u) => (
                    <li key={u.userId}>
                      <button type="button" onClick={() => setPerson(u)}>
                        <Avatar name={u.fullName} url={u.avatarUrl} size={28} />
                        <span className="grow" style={{ minWidth: 0 }}>
                          <span className="bold small ellipsis" style={{ display: 'block' }}>{u.fullName}</span>
                          <span className="tiny muted ellipsis" style={{ display: 'block' }}>{u.email}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        <Field label="Note (optional)" htmlFor="gp-note" hint="For example: paid $120 cash. Only staff see this.">
          <input id="gp-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Banner tone="danger"><span>{error}</span></Banner>}
      </div>
    </Modal>
  );
}

/** Who has a set of visits and how many visits each has left. */
function HoldersDialog({ pkg, onClose, onGive }: { pkg: Pkg; onClose: () => void; onGive: () => void }) {
  const q = useQuery({ queryKey: PQK.holders(pkg.id), queryFn: () => api.get<Holder[]>(`/packages/${pkg.id}/holders`) });
  const list = q.data ?? [];
  return (
    <Modal
      open
      onClose={onClose}
      title={`Who has ${pkg.name}`}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
          <button className="btn btn-primary" onClick={onGive}><Gift size={16} /> Give to a client</button>
        </>
      }
    >
      {q.isLoading ? <Spinner /> : q.error ? (
        <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <Empty icon={<Users size={36} />} title="Nobody has it yet" message="When a client buys it, or you give it to one, they show here." />
      ) : (
        <div>
          {list.map((h) => {
            const st = purchaseStatus(h.status);
            return (
              <div key={h.id} className="pk-holder">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <span className="row" style={{ gap: 10, minWidth: 0 }}>
                    <Avatar name={h.clientName} size={32} />
                    <span style={{ minWidth: 0 }}>
                      <span className="bold small" style={{ display: 'block', overflowWrap: 'anywhere' }}>{h.clientName ?? 'Client'}</span>
                      <span className="tiny muted">
                        {[`${h.visitsLeft} of ${h.visitsTotal} visits left`, h.expiresAt ? `use by ${dayLabel(h.expiresAt)}` : 'no end date', h.manual ? 'given at the desk' : 'bought online'].join(' · ')}
                      </span>
                    </span>
                  </span>
                  <Pill tone={st.tone}>{st.label}</Pill>
                </div>
                {h.credits.length > 1 && (
                  <p className="tiny muted" style={{ marginTop: 6, paddingLeft: 42 }}>
                    {h.credits.map((c) => `${c.serviceName}: ${c.left} of ${c.total}`).join(' · ')}
                  </p>
                )}
                {h.note && <p className="tiny soft" style={{ marginTop: 4, paddingLeft: 42, overflowWrap: 'anywhere' }}>“{h.note}”</p>}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

