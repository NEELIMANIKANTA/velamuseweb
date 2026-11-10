// Service menu: stylists their own services, managers their salon's, admins every salon's.
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Globe, ImageOff, Pencil, Plus, Search, Sparkles, Star, Store, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { minutesLabel, usd } from '@/lib/format';
import type { Category, Salon, Service, User } from '@/lib/types';
import { Banner, Card, Chips, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Switch, Thumb, useToast } from '@/components/ui';

const DEFAULT_CATEGORIES = ['Haircut', 'Color & Highlights', 'Styling & Blowout', "Men's Grooming", 'Hair & Scalp Care', 'Texture & Curls'];
const AUDIENCES = ['Unisex', 'Women', 'Men', 'Kids'];
const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180];
const REBOOK_WEEKS = [0, 2, 3, 4, 6, 8, 10, 12, 16, 26];

/** Who may change a service (the server enforces the same rules). */
function canEdit(u: User, s: Service): boolean {
  if (u.activeRole === 'ROLE_ADMIN') return true;
  if (s.salonId == null) return false;
  if (s.salonId !== u.salonId) return false;
  if (u.activeRole === 'ROLE_MANAGER') return true;
  return u.activeRole === 'ROLE_STYLIST' && s.stylistId === u.userId;
}

function bodyFor(s: Partial<Service> & { personal: boolean }) {
  return {
    name: s.name,
    category: s.category,
    description: s.description ?? '',
    price: s.price,
    discountPrice: s.discountPrice ?? null,
    durationMinutes: s.durationMinutes,
    targetAudience: s.targetAudience ?? 'Unisex',
    salonId: s.salonId ?? null,
    personal: s.personal,
    imageUrl: s.imageUrl ?? null,
    active: s.active ?? true,
    popular: !!s.popular,
    featured: !!s.featured,
    tags: s.tags ?? [],
    rebookWeeks: s.rebookWeeks ?? 0,
  };
}

export function StaffServices() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const role = user?.activeRole;
  const isAdmin = role === 'ROLE_ADMIN';
  const isManager = role === 'ROLE_MANAGER';
  const isStylist = role === 'ROLE_STYLIST';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [audience, setAudience] = useState('All');
  // null = all studios, -1 = services offered at every salon, >0 = one salon (admin only)
  const [studio, setStudio] = useState<number | null>(null);
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Service | null>(null);
  const [newCategory, setNewCategory] = useState(false);
  const [categoryTable, setCategoryTable] = useState(false);

  const services = useQuery({
    queryKey: ['staff', 'services', isAdmin && studio != null && studio > 0 ? studio : null],
    queryFn: () => api.get<Service[]>(`/catalog/services${isAdmin && studio != null && studio > 0 ? `?salonId=${studio}` : ''}`),
  });
  const categories = useQuery({ queryKey: ['staff', 'categories'], queryFn: () => api.get<Category[]>('/catalog/categories') });
  const salons = useQuery({ queryKey: ['staff', 'salons'], queryFn: () => api.get<Salon[]>('/catalog/salons') });

  const toggle = useMutation({
    mutationFn: (s: Service) => api.put<Service>(`/catalog/services/${s.id}`, bodyFor({ ...s, active: !s.active, personal: s.stylistId != null })),
    onSuccess: (s) => {
      toast(s.active ? `${s.name} is now active (bookable)` : `${s.name} is now hidden from clients`);
      qc.invalidateQueries({ queryKey: ['staff', 'services'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  const del = useMutation({
    mutationFn: (s: Service) => api.del(`/catalog/services/${s.id}`),
    onSuccess: () => {
      setDeleting(null);
      toast('Service deleted successfully');
      qc.invalidateQueries({ queryKey: ['staff', 'services'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const catNames = useMemo(
    () => (categories.data ?? []).filter((c) => c.active !== false).sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999)).map((c) => c.name),
    [categories.data],
  );

  const filtered = useMemo(() => {
    let list = services.data ?? [];
    if (category !== 'All') list = list.filter((s) => s.category.toLowerCase() === category.toLowerCase());
    if (studio === -1) list = list.filter((s) => s.salonId == null);
    if (isStylist && user) list = list.filter((s) => s.stylistId == null || s.stylistId === user.userId);
    if (audience !== 'All') list = list.filter((s) => (s.targetAudience ?? '').toLowerCase() === audience.toLowerCase() || s.targetAudience === 'Unisex');
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((s) =>
        s.name.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.tags ?? []).some((t) => t.toLowerCase().includes(q)),
      );
    }
    return [...list].sort((a, b) => (a.featured !== b.featured ? (a.featured ? -1 : 1) : a.popular !== b.popular ? (a.popular ? -1 : 1) : a.name.localeCompare(b.name)));
  }, [services.data, category, studio, isStylist, user, audience, search]);

  if (!user) return null;
  const filtersOn = category !== 'All' || audience !== 'All' || studio != null || search.trim() !== '';

  return (
    <>
      <PageHeader
        eyebrow={isStylist ? 'Stylist' : isManager ? user.salonName ?? 'Your salon' : 'All salons'}
        title={isStylist ? 'My services' : 'Salon services'}
        sub={isStylist
          ? 'Your own services (only you are booked for them) and the salon menu.'
          : isManager
            ? "Your salon's menu. Services offered at every salon are set by an admin."
            : 'Every salon menu and the services offered everywhere.'}
        actions={<button className="btn btn-gold" onClick={() => setEditing('new')}><Plus size={18} /> Add service</button>}
      />

      <div className="stack-lg">
        <div className="card stack">
          <div className="row wrap">
            <div className="staff-search">
              <Search size={18} aria-hidden="true" />
              <input className="input" type="search" aria-label="Search services" placeholder="Search service name, tag, or description" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {filtersOn && (
              <button className="btn btn-text btn-sm" onClick={() => { setSearch(''); setCategory('All'); setAudience('All'); setStudio(null); }}>Clear filters</button>
            )}
          </div>
          {isAdmin && (
            <div className="field">
              <span className="label">Studio</span>
              <div className="chips" role="group" aria-label="Studio">
                <button type="button" className="chip" aria-pressed={studio == null} onClick={() => setStudio(null)}>All studios</button>
                <button type="button" className="chip" aria-pressed={studio === -1} onClick={() => setStudio(-1)}><Globe size={14} aria-hidden="true" /> Global menu</button>
                {(salons.data ?? []).map((s) => (
                  <button key={s.salonId} type="button" className="chip" aria-pressed={studio === s.salonId} onClick={() => setStudio(s.salonId)}>{s.name}</button>
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <span className="label">Category</span>
            <div className="chips" role="group" aria-label="Category">
              {['All', ...catNames].map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
              ))}
              {(isAdmin || isManager) && (
                <button type="button" className="chip" onClick={() => setNewCategory(true)}><Plus size={14} aria-hidden="true" /> New category</button>
              )}
              {isAdmin && (
                <button type="button" className="chip" onClick={() => setCategoryTable(true)}>Category table ({categories.data?.length ?? 0})</button>
              )}
            </div>
          </div>
          <div className="field">
            <span className="label">Audience</span>
            <Chips label="Audience" value={audience} onChange={setAudience} options={['All', ...AUDIENCES].map((a) => ({ value: a, label: a }))} />
          </div>
        </div>

        <Load q={services}>
          {() =>
            filtered.length === 0 ? (
              <Empty
                icon={<Sparkles size={40} />}
                title="No services found"
                message={search.trim() ? `No results matching "${search.trim()}". Try another search term.` : 'Get started by creating your first salon service.'}
                action={<button className="btn btn-gold btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> Create service</button>}
              />
            ) : (
              <div className="grid-2" style={{ alignItems: 'start' }}>
                {filtered.map((s) => (
                  <ServiceCard
                    key={s.id}
                    s={s}
                    editable={canEdit(user, s)}
                    busy={toggle.isPending}
                    onToggle={() => toggle.mutate(s)}
                    onEdit={() => setEditing(s)}
                    onDelete={() => setDeleting(s)}
                  />
                ))}
              </div>
            )
          }
        </Load>
      </div>

      {editing && (
        <ServiceForm
          user={user}
          existing={editing === 'new' ? null : editing}
          salons={salons.data ?? []}
          categories={catNames}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ['staff', 'services'] });
            qc.invalidateQueries({ queryKey: ['staff', 'categories'] });
          }}
        />
      )}
      {newCategory && (
        <NewCategoryModal
          onClose={() => setNewCategory(false)}
          onCreated={(name) => {
            setNewCategory(false);
            setCategory(name);
            qc.invalidateQueries({ queryKey: ['staff', 'categories'] });
          }}
        />
      )}
      {categoryTable && <CategoryTableModal categories={categories.data ?? []} onClose={() => setCategoryTable(false)} />}
      <Confirm
        open={!!deleting}
        title="Delete service?"
        message={deleting ? `Are you sure you want to remove "${deleting.name}"? This service will no longer be available for booking.` : ''}
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  );
}

function ServiceCard({ s, editable, busy, onToggle, onEdit, onDelete }: { s: Service; editable: boolean; busy: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void }) {
  const hasDiscount = s.discountPrice != null && s.discountPrice < s.price;
  return (
    <Card className={`staff-svc ${s.active ? '' : 'off'}`}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <span className="staff-cat">{s.category}</span>
          {s.targetAudience && <span className="staff-tag">{s.targetAudience}</span>}
          {s.popular && <Pill tone="warn"><Star size={12} aria-hidden="true" /> Popular</Pill>}
          {s.featured && <Pill tone="info">Featured</Pill>}
          {s.salonName ? (
            <span className="staff-tag"><Store size={11} aria-hidden="true" /> {s.salonName}</span>
          ) : (
            <span className="staff-tag"><Globe size={11} aria-hidden="true" /> All studios</span>
          )}
        </div>
        {editable && <Switch label={s.active ? `Hide ${s.name} from clients` : `Make ${s.name} bookable`} checked={s.active} disabled={busy} onChange={onToggle} />}
      </div>
      <div className="row-top">
        <Thumb url={s.imageUrl} size={72} label={s.imageUrl ? `${s.name} photo` : undefined} />
        <div className="grow" style={{ minWidth: 0 }}>
          <p className="bold" style={{ fontFamily: 'var(--display)', fontSize: 17, color: s.active ? undefined : 'var(--muted)' }}>{s.name}</p>
          {s.description && <p className="small muted" style={{ marginTop: 4 }}>{s.description}</p>}
          <p className="small" style={{ marginTop: 6 }}>
            <span className="bold">{usd(hasDiscount ? s.discountPrice : s.price)}</span>
            {hasDiscount && <span className="staff-strike">{usd(s.price)}</span>}
            <span className="muted"> · {minutesLabel(s.durationMinutes)}</span>
          </p>
          {s.stylistName && <p className="tiny muted" style={{ marginTop: 4 }}>By {s.stylistName} (personal service)</p>}
          {s.rebookWeeks ? <p className="tiny muted" style={{ marginTop: 2 }}>Rebook reminder {s.rebookWeeks} weeks after the visit</p> : null}
          {!s.active && <p className="tiny" style={{ marginTop: 4, color: 'var(--warn-text)' }}>Hidden from clients</p>}
        </div>
      </div>
      {(s.tags ?? []).length > 0 && (
        <div className="tags">{s.tags!.map((t) => <span key={t} className="staff-tag">{t}</span>)}</div>
      )}
      {editable ? (
        <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}><Pencil size={15} /> Edit</button>
          <button className="btn btn-danger-text btn-sm" onClick={onDelete}><Trash2 size={15} /> Delete</button>
        </div>
      ) : (
        <p className="tiny muted">{s.salonId == null ? 'Offered at every salon. Only admins change it.' : s.stylistId != null ? "Another stylist's personal service." : 'Salon service. Your manager changes it.'}</p>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ form

const CUSTOM = '__custom__';

function ServiceForm({ user, existing, salons, categories, onClose, onSaved }: { user: User; existing: Service | null; salons: Salon[]; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const role = user.activeRole;
  const isAdmin = role === 'ROLE_ADMIN';
  const isStylist = role === 'ROLE_STYLIST';
  const canAddCategory = isAdmin || role === 'ROLE_MANAGER';
  const file = useRef<HTMLInputElement>(null);

  const allCats = useMemo(() => [...new Set([...DEFAULT_CATEGORIES, ...categories, ...(existing ? [existing.category] : [])])], [categories, existing]);
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'Haircut');
  const [customCat, setCustomCat] = useState('');
  const [price, setPrice] = useState(existing ? String(existing.price) : '');
  const [discount, setDiscount] = useState(existing?.discountPrice != null ? String(existing.discountPrice) : '');
  const [duration, setDuration] = useState(existing?.durationMinutes ?? 45);
  const [audience, setAudience] = useState(existing?.targetAudience ?? 'Unisex');
  const [rebook, setRebook] = useState(existing?.rebookWeeks ?? 0);
  const [desc, setDesc] = useState(existing?.description ?? '');
  const [tags, setTags] = useState((existing?.tags ?? []).join(', '));
  const [active, setActive] = useState(existing?.active ?? true);
  const [popular, setPopular] = useState(existing?.popular ?? false);
  const [featured, setFeatured] = useState(existing?.featured ?? false);
  const [imageUrl, setImageUrl] = useState<string | null>(existing?.imageUrl ?? null);
  const [salonId, setSalonId] = useState<number | null>(existing ? existing.salonId ?? null : role === 'ROLE_MANAGER' ? user.salonId ?? null : null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Personal services: a stylist's own (only they are booked). A manager's or admin's edit keeps a stylist's service personal.
  const personal = isStylist ? true : existing?.stylistId != null;
  const durations = [...new Set([...DURATIONS, duration])].sort((a, b) => a - b);
  const audiences = [...new Set([...AUDIENCES, audience])];

  async function uploadPhoto(f: File) {
    if (f.size > 5 * 1024 * 1024) return toast('This photo is larger than 5 MB. Please pick a smaller one.', true);
    const form = new FormData();
    form.append('file', f);
    setUploading(true);
    try {
      const r = await api.upload<{ url: string }>('/catalog/images', form);
      setImageUrl(r.url);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    const e: Record<string, string> = {};
    const cat = category === CUSTOM ? customCat.trim() : category;
    const p = Number(price);
    const d = discount.trim() ? Number(discount) : null;
    if (!name.trim()) e.name = 'Please enter a service title';
    if (!price.trim()) e.price = 'Required';
    else if (Number.isNaN(p) || p < 0) e.price = 'Invalid';
    if (d != null && (Number.isNaN(d) || d < 0 || (!Number.isNaN(p) && d >= p))) e.discount = 'Must be lower than the price';
    if (!cat) e.category = category === CUSTOM ? 'Enter category name' : 'Please select or enter a category';
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    try {
      if (category === CUSTOM && !allCats.some((c) => c.toLowerCase() === cat.toLowerCase())) {
        await api.post('/catalog/categories', { name: cat, description: '' });
      }
      const body = bodyFor({
        name: name.trim(),
        category: cat,
        description: desc.trim(),
        price: p,
        discountPrice: d,
        durationMinutes: duration,
        targetAudience: audience,
        salonId: isAdmin ? salonId : user.salonId ?? null,
        personal,
        imageUrl,
        active,
        popular,
        featured,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        rebookWeeks: rebook || null,
      });
      const saved = existing ? await api.put<Service>(`/catalog/services/${existing.id}`, body) : await api.post<Service>('/catalog/services', body);
      toast(existing ? `Service "${saved.name}" updated.` : `Service "${saved.name}" added to the menu.`);
      onSaved();
    } catch (err) {
      toast(errorText(err), true);
      setSaving(false);
    }
  }

  const salonLabel = salons.find((s) => s.salonId === (isAdmin ? salonId : user.salonId))?.name ?? existing?.salonName ?? user.salonName ?? 'your salon';

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={existing ? 'Edit service' : 'Add service'}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-gold" disabled={saving || uploading} onClick={submit}>{saving ? 'Saving…' : existing ? 'Save changes' : 'Publish service'}</button>
        </>
      }
    >
      <div className="stack">
        <p className="small muted">Configure salon service details and pricing.</p>

        <div className="staff-photo">
          <Thumb url={imageUrl} w={120} h={90} label={imageUrl ? 'Service photo' : undefined} />
          <div className="stack" style={{ gap: 6 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => file.current?.click()}>
                <Camera size={16} /> {uploading ? 'Uploading…' : imageUrl ? 'Change photo' : 'Add photo'}
              </button>
              {imageUrl && (
                <button type="button" className="btn btn-text btn-sm" onClick={() => setImageUrl(null)}><ImageOff size={16} /> Remove</button>
              )}
            </div>
            <span className="tiny muted">JPEG, PNG or WebP, up to 5 MB.</span>
          </div>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) uploadPhoto(f);
          }} />
        </div>

        <Field label="Service title" htmlFor="sv-name" error={errors.name}>
          <input id="sv-name" className="input" placeholder="e.g. Signature Scissor Cut & Blowdry" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        {isAdmin ? (
          <Field label="Studio availability" htmlFor="sv-salon">
            <select id="sv-salon" className="select" value={salonId ?? ''} onChange={(e) => setSalonId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">All studios (platform global)</option>
              {salons.map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
              {salonId != null && !salons.some((s) => s.salonId === salonId) && <option value={salonId}>{existing?.salonName ?? `Studio #${salonId}`}</option>}
            </select>
          </Field>
        ) : (
          <Banner tone="info">
            {personal
              ? isStylist
                ? `Your personal service at ${salonLabel}: only you are booked for it.`
                : `${existing?.stylistName ?? 'A stylist'}'s personal service at ${salonLabel}.`
              : `Salon service at ${salonLabel}: any stylist there can be booked for it.`}
          </Banner>
        )}

        <div className="grid-2">
          <Field label="Category" htmlFor="sv-cat" error={errors.category}>
            <select id="sv-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {allCats.map((c) => <option key={c} value={c}>{c}</option>)}
              {canAddCategory && <option value={CUSTOM}>+ Add new category…</option>}
            </select>
          </Field>
          {category === CUSTOM ? (
            <Field label="New category name" htmlFor="sv-newcat">
              <input id="sv-newcat" className="input" placeholder="e.g. Keratin Care" value={customCat} onChange={(e) => setCustomCat(e.target.value)} />
            </Field>
          ) : (
            <Field label="Target audience" htmlFor="sv-aud">
              <select id="sv-aud" className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {audiences.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </Field>
          )}
        </div>
        {category === CUSTOM && (
          <Field label="Target audience" htmlFor="sv-aud2">
            <select id="sv-aud2" className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>
              {audiences.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Field>
        )}

        <div className="grid-3">
          <Field label="Price ($)" htmlFor="sv-price" error={errors.price}>
            <input id="sv-price" className="input" inputMode="decimal" placeholder="e.g. 65" value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Field label="Promo price ($, optional)" htmlFor="sv-disc" error={errors.discount}>
            <input id="sv-disc" className="input" inputMode="decimal" placeholder="e.g. 55" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </Field>
          <Field label="Duration" htmlFor="sv-dur">
            <select id="sv-dur" className="select" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {durations.map((d) => <option key={d} value={d}>{minutesLabel(d)}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Remind client to rebook" htmlFor="sv-rebook" hint="An inbox reminder, and a text for clients who agreed to offers.">
          <select id="sv-rebook" className="select" value={rebook} onChange={(e) => setRebook(Number(e.target.value))}>
            {REBOOK_WEEKS.map((w) => <option key={w} value={w}>{w === 0 ? 'No reminder' : `${w} weeks after the visit`}</option>)}
          </select>
        </Field>

        <Field label="Description and included steps" htmlFor="sv-desc">
          <textarea id="sv-desc" className="textarea" rows={3} placeholder="Describe what the service includes (e.g. wash, relaxing scalp massage, blowdry finish)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <Field label="Feature tags (comma-separated)" htmlFor="sv-tags">
          <input id="sv-tags" className="input" placeholder="e.g. Wash Included, Hot Towel, Olaplex No.1" value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>

        <div className="card flat stack" style={{ background: 'var(--warm)' }}>
          {[
            { label: 'Active (bookable in menu)', hint: active ? 'Clients can view and book online' : 'Hidden from client catalog', value: active, set: setActive },
            { label: 'Mark as popular service', hint: 'Highlighted with a gold badge in the menu', value: popular, set: setPopular },
            { label: 'Featured', hint: 'Shown first in the menu', value: featured, set: setFeatured },
          ].map((t) => (
            <div key={t.label} className="row-top">
              <div className="grow">
                <p className="bold small">{t.label}</p>
                <p className="tiny muted">{t.hint}</p>
              </div>
              <Switch label={t.label} checked={t.value} onChange={t.set} />
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ categories

function NewCategoryModal({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const save = useMutation({
    mutationFn: () => api.post<Category>('/catalog/categories', { name: name.trim(), description: desc.trim() }),
    onSuccess: (c) => {
      toast('Category added');
      onCreated(c?.name ?? name.trim());
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal
      open
      onClose={onClose}
      title="New service category"
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-gold" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>Add category</button>
        </>
      }
    >
      <div className="stack">
        <Field label="Category name" htmlFor="ct-name">
          <input id="ct-name" className="input" placeholder="e.g. Nails & Spa, Keratin Care, Beard Grooming" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description (optional)" htmlFor="ct-desc">
          <textarea id="ct-desc" className="textarea" rows={2} placeholder="e.g. Luxury manicures, pedicures, and nail extensions" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function CategoryTableModal({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState<Category | null>(null);
  const del = useMutation({
    mutationFn: (c: Category) => api.del(`/catalog/categories/${c.id}`),
    onSuccess: () => {
      setDeleting(null);
      toast('Category deleted');
      qc.invalidateQueries({ queryKey: ['staff', 'categories'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  const sorted = [...categories].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999));
  return (
    <Modal open onClose={onClose} title="Category table" actions={<button className="btn btn-primary" onClick={onClose}>Done</button>}>
      <div className="list">
        {sorted.map((c) => (
          <div key={c.id} className="list-row">
            <div className="grow" style={{ minWidth: 0 }}>
              <p className="bold small">{c.name} {c.active === false && <Pill tone="danger">Off</Pill>}</p>
              {c.description && <p className="tiny muted">{c.description}</p>}
            </div>
            {DEFAULT_CATEGORIES.includes(c.name) ? (
              <span className="tiny muted">Default</span>
            ) : (
              <button className="icon-btn" aria-label={`Delete category ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={17} /></button>
            )}
          </div>
        ))}
      </div>
      <Confirm
        open={!!deleting}
        title="Delete this category?"
        message={deleting ? `"${deleting.name}" is removed from the category list.` : ''}
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Modal>
  );
}
