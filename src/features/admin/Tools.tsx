import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, Bot, Brush, ListTree, CheckCircle2, Smile, FileClock, HardDrive, LayoutList, Leaf, MonitorSmartphone, Palette, Pencil, Plus,
  RefreshCw, Scissors, Search, Smartphone, Sparkles, Store, Tags, Trash2, Users, Waves, Wind, CreditCard, BadgeDollarSign,
  Package, ToggleRight,
} from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import type { Category } from '@/lib/types';
import { Banner, Card, Chips, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Spinner, Switch, useToast } from '@/components/ui';
import { scrubPaths, storageLabel, type StorageHealth } from './shared';
import './admin.css';

type Group = 'All' | 'Operations' | 'Catalog' | 'Security' | 'Platform';

interface Tool {
  name: string;
  group: Exclude<Group, 'All'>;
  icon: ReactNode;
  description: string;
  tags: string[];
  to?: string;
  section?: string;
}

const TOOLS: Tool[] = [
  { name: 'Salons', group: 'Operations', icon: <Store size={20} />, description: 'Salon locations and chairs.', tags: ['Locations', 'Stations'], to: '/app/salons' },
  { name: 'Services', group: 'Catalog', icon: <Scissors size={20} />, description: 'Treatments, pricing, and durations.', tags: ['Pricing', 'Durations'], to: '/app/services' },
  { name: 'Categories', group: 'Catalog', icon: <Tags size={20} />, description: 'Service categories and their order.', tags: ['Taxonomy', 'Ordering'], section: 'tools-categories' },
  { name: 'Users', group: 'Operations', icon: <Users size={20} />, description: 'Staff directory and roles.', tags: ['Multi-role', 'Stylists'], to: '/app/users' },
  { name: 'Audit log', group: 'Security', icon: <FileClock size={20} />, description: 'Who did what, and from where.', tags: ['Forensics', 'IP trails'], to: '/app/audit' },
  { name: 'Devices', group: 'Security', icon: <MonitorSmartphone size={20} />, description: 'Your signed-in devices (on your Profile).', tags: ['Sessions', 'Sign out'], to: '/app/profile' },
  { name: 'Consultation', group: 'Operations', icon: <Sparkles size={20} />, description: 'Consultation flow and chair board.', tags: ['AI clarity', 'Chairs'], to: '/app/consult' },
  { name: 'Consultation questions', group: 'Operations', icon: <ListTree size={20} />, description: 'Choices staff pick from in consultation steps 1 to 6.', tags: ['Steps 1-6', 'Choices'], to: '/app/consult-options' },
  { name: 'Features', group: 'Platform', icon: <ToggleRight size={20} />, description: 'Turn studio discovery, online booking, reviews and practice mode on or off.', tags: ['Switches', 'Everyone'], to: '/app/features' },
  { name: 'Product lines', group: 'Catalog', icon: <Package size={20} />, description: 'Brands and lines each salon uses. The consultation AI suggests only these.', tags: ['Brands', 'AI'], to: '/app/product-lines' },
  { name: 'Payments', group: 'Platform', icon: <CreditCard size={20} />, description: 'Stripe keys for plans, and booking payments for each studio.', tags: ['Stripe', 'Deposits'], to: '/app/payments' },
  { name: 'Plans & subscriptions', group: 'Platform', icon: <BadgeDollarSign size={20} />, description: 'Plans people can buy, and who has which plan.', tags: ['Plans', 'Subscriptions'], to: '/app/plans' },
  { name: 'AI settings', group: 'Security', icon: <Bot size={20} />, description: 'Gemini and ChatGPT keys, models, and photo reading.', tags: ['Gemini', 'ChatGPT', 'Vision'], to: '/app/ai' },
  { name: 'App versions', group: 'Platform', icon: <Smartphone size={20} />, description: 'Latest version, forced updates, and maintenance mode.', tags: ['Force update', 'Maintenance'], section: 'tools-versions' },
  { name: 'Video storage', group: 'Platform', icon: <HardDrive size={20} />, description: 'Check that lesson and practice videos can be saved.', tags: ['Self-test', 'Uploads'], section: 'tools-storage' },
];

/** "More tools" hub for admins: shortcuts plus categories, app versions and the storage self-test. */
export default function Tools() {
  const { user } = useAuth();
  const [group, setGroup] = useState<Group>('All');
  const [query, setQuery] = useState('');
  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="These tools are for platform admins." />;

  const q = query.trim().toLowerCase();
  const shown = TOOLS.filter(
    (t) => (group === 'All' || t.group === group) && (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.tags.some((x) => x.toLowerCase().includes(q))),
  );
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <>
      <PageHeader eyebrow="Admin" title="More tools" sub="Open any tool directly." />
      <div className="row wrap" style={{ gap: 10, marginBottom: 10 }}>
        <div className="adm-search">
          <Search size={17} aria-hidden="true" />
          <input className="input" type="search" aria-label="Search tools" placeholder="Search tools" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Pill tone="neutral">{shown.length} tools</Pill>
      </div>
      <Chips<Group> label="Tool group" value={group} onChange={setGroup}
        options={(['All', 'Operations', 'Catalog', 'Security', 'Platform'] as Group[]).map((g) => ({ value: g, label: g }))} />

      <div style={{ marginTop: 16 }}>
        {shown.length === 0 ? (
          <Empty icon={<Search size={36} />} title="No tools found" message="Try a different word or clear the filter." />
        ) : (
          <div className="adm-tiles">
            {shown.map((t) => {
              const body = (
                <>
                  <span className="ico" aria-hidden="true">{t.icon}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="t" style={{ display: 'block' }}>{t.name}</span>
                    <span className="s" style={{ display: 'block' }}>{t.description}</span>
                  </span>
                </>
              );
              return t.to ? (
                <Link key={t.name} to={t.to} className="adm-tile">{body}</Link>
              ) : (
                <button key={t.name} type="button" className="adm-tile" onClick={() => jump(t.section!)}>{body}</button>
              );
            })}
          </div>
        )}
      </div>

      <Categories />
      <AppVersions />
      <StorageCheck />
    </>
  );
}

// ------------------------------------------------------------------ categories

const ICONS: { key: string; label: string; icon: ReactNode }[] = [
  { key: 'content_cut', label: 'Scissors', icon: <Scissors size={18} /> },
  { key: 'palette', label: 'Palette', icon: <Palette size={18} /> },
  { key: 'air', label: 'Air', icon: <Wind size={18} /> },
  { key: 'face', label: 'Face', icon: <Smile size={18} /> },
  { key: 'spa', label: 'Spa', icon: <Leaf size={18} /> },
  { key: 'waves', label: 'Waves', icon: <Waves size={18} /> },
  { key: 'brush', label: 'Brush', icon: <Brush size={18} /> },
  { key: 'auto_awesome', label: 'Sparkle', icon: <Sparkles size={18} /> },
];
const iconFor = (k?: string | null) => ICONS.find((i) => i.key === k)?.icon ?? <Leaf size={18} />;

function Categories() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api.get<Category[]>('/catalog/categories') });
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const remove = useMutation({
    mutationFn: (c: Category) => api.del<string>(`/catalog/categories/${c.id}`),
    onSuccess: (_d, c) => {
      setDeleting(null);
      toast(`Category "${c.name}" deleted`);
      qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
      qc.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div id="tools-categories" style={{ scrollMarginTop: 16 }}>
      <Section
        title="Service categories"
        count={q.data?.length}
        action={<div className="row" style={{ gap: 6 }}>
          <Link className="btn btn-text btn-sm" to="/app/services"><LayoutList size={15} /> Services</Link>
          <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> Add category</button>
        </div>}
      >
        {q.isLoading ? (
          <Spinner />
        ) : q.error ? (
          <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
        ) : (q.data ?? []).length === 0 ? (
          <Empty title="No categories yet" message="Add one to group services on the menu." />
        ) : (
          <Card style={{ paddingTop: 4, paddingBottom: 4 }}>
            <div className="list">
              {(q.data ?? []).map((c) => (
                <div key={c.id} className="list-row">
                  <span className="adm-ico" style={{ width: 38, height: 38 }} aria-hidden="true">{iconFor(c.iconName)}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p className="bold ellipsis">{c.name} <span className="tiny muted">#{c.id}</span></p>
                    {c.description && <p className="small muted ellipsis">{c.description}</p>}
                  </div>
                  <Pill tone={c.active === false ? 'neutral' : 'ok'}>{c.active === false ? 'Hidden' : 'Active'}</Pill>
                  <button className="icon-btn" style={{ width: 38, height: 38 }} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></button>
                  <button className="icon-btn" style={{ width: 38, height: 38, color: 'var(--danger-text)' }} aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </Section>
      {editing && <CategoryDialog category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <Confirm
        open={!!deleting}
        danger
        title="Delete category"
        confirm="Delete"
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        message={deleting ? `Delete "${deleting.name}"? Categories that still have services can't be deleted; move or delete those services first.` : ''}
      />
    </div>
  );
}

function CategoryDialog({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [icon, setIcon] = useState(category?.iconName ?? 'content_cut');
  const [active, setActive] = useState(category?.active !== false);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: description.trim(), iconName: icon, active };
      return category ? api.put<Category>(`/catalog/categories/${category.id}`, body) : api.post<Category>('/catalog/categories', body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'categories'] });
      qc.invalidateQueries({ queryKey: ['categories'] });
      toast(category ? 'Category updated' : `Category "${name.trim()}" created`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });
  return (
    <Modal open onClose={onClose} title={category ? 'Edit category' : 'Add category'}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending || !name.trim()} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : category ? 'Save' : 'Create'}
        </button>
      </>}>
      <div className="stack">
        <Field label="Category name" htmlFor="cat-name">
          <input id="cat-name" className="input" placeholder="e.g. Bridal & Special Occasion" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} />
        </Field>
        <Field label="Description" htmlFor="cat-desc">
          <textarea id="cat-desc" className="textarea" rows={2} placeholder="Brief description of the services in this category" value={description}
            onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="field">
          <span className="label" id="cat-icon">Icon</span>
          <div className="adm-pick" role="group" aria-labelledby="cat-icon">
            {ICONS.map((i) => (
              <button key={i.key} type="button" aria-label={i.label} aria-pressed={icon === i.key} onClick={() => setIcon(i.key)}>{i.icon}</button>
            ))}
          </div>
        </div>
        <div className="row between">
          <div>
            <p className="bold small">Show on the menu</p>
            <p className="tiny muted">Hidden categories are only visible to admins and managers.</p>
          </div>
          <Switch label="Show on the menu" checked={active} onChange={setActive} />
        </div>
        {error && <Banner tone="danger">{error}</Banner>}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ app versions

interface VersionConfig {
  id: number;
  platform: 'ANDROID' | 'IOS' | 'WINDOWS' | 'MACOS' | 'WEB';
  latestVersion: string;
  minSupportedVersion: string;
  forceUpdate: boolean;
  maintenanceMode: boolean;
  maintenanceTitle?: string | null;
  maintenanceMessage?: string | null;
  updateTitle?: string | null;
  updateMessage?: string | null;
  updateUrl?: string | null;
  updatedAt?: string | null;
}
const PLATFORM_LABEL: Record<string, string> = { ANDROID: 'Android', IOS: 'iPhone & iPad', WINDOWS: 'Windows', MACOS: 'Mac', WEB: 'Web' };
const SEMVER = /^\d+\.\d+\.\d+$/;
function cmpVersion(a: string, b: string) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

function AppVersions() {
  const q = useQuery({ queryKey: ['admin', 'app-versions'], queryFn: () => api.get<VersionConfig[]>('/app/versions') });
  const [editing, setEditing] = useState<VersionConfig | null>(null);
  return (
    <div id="tools-versions" style={{ scrollMarginTop: 16 }}>
      <Section title="App versions" count={q.data?.length}>
        <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
          What each app checks when it opens: the latest version, the oldest version still allowed, and whether the app is in maintenance.
        </p>
        {q.isLoading ? (
          <Spinner />
        ) : q.error ? (
          <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
        ) : (q.data ?? []).length === 0 ? (
          <Empty title="No platforms set up" message="The server creates these when it starts." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Platform</th>
                  <th scope="col">Latest</th>
                  <th scope="col">Oldest allowed</th>
                  <th scope="col">Update</th>
                  <th scope="col">Maintenance</th>
                  <th scope="col">Changed</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {(q.data ?? []).map((v) => (
                  <tr key={v.platform}>
                    <td className="bold">{PLATFORM_LABEL[v.platform] ?? v.platform}</td>
                    <td className="adm-mono">{v.latestVersion}</td>
                    <td className="adm-mono">{v.minSupportedVersion}</td>
                    <td><Pill tone={v.forceUpdate ? 'warn' : 'neutral'}>{v.forceUpdate ? 'Required' : 'Optional'}</Pill></td>
                    <td><Pill tone={v.maintenanceMode ? 'danger' : 'ok'}>{v.maintenanceMode ? 'On' : 'Off'}</Pill></td>
                    <td className="small muted" style={{ whiteSpace: 'nowrap' }}>{dateTime(v.updatedAt)}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => setEditing(v)} aria-label={`Edit ${PLATFORM_LABEL[v.platform] ?? v.platform}`}><Pencil size={15} /> Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {editing && <VersionDialog config={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VersionDialog({ config, onClose }: { config: VersionConfig; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({
    latestVersion: config.latestVersion ?? '',
    minSupportedVersion: config.minSupportedVersion ?? '',
    forceUpdate: !!config.forceUpdate,
    maintenanceMode: !!config.maintenanceMode,
    maintenanceTitle: config.maintenanceTitle ?? '',
    maintenanceMessage: config.maintenanceMessage ?? '',
    updateTitle: config.updateTitle ?? '',
    updateMessage: config.updateMessage ?? '',
    updateUrl: config.updateUrl ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setError(null);
  };
  const label = PLATFORM_LABEL[config.platform] ?? config.platform;

  const save = useMutation({
    mutationFn: () =>
      api.put<VersionConfig>(`/app/versions/${config.platform}`, {
        ...f,
        latestVersion: f.latestVersion.trim(),
        minSupportedVersion: f.minSupportedVersion.trim(),
        updateUrl: f.updateUrl.trim(),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'app-versions'] });
      toast(`${label} version settings saved`);
      onClose();
    },
    onError: (e) => {
      setConfirming(false);
      setError(errorText(e));
    },
  });

  function submit() {
    const latest = f.latestVersion.trim();
    const min = f.minSupportedVersion.trim();
    if (!SEMVER.test(latest) || !SEMVER.test(min)) return setError('Versions look like 1.2.0 (three numbers separated by dots).');
    if (cmpVersion(min, latest) > 0) return setError('The oldest allowed version can’t be newer than the latest version.');
    if (f.updateUrl.trim() && !/^https:\/\//i.test(f.updateUrl.trim())) return setError('The update link must start with https://');
    // Turning on maintenance or a forced update locks people out, so ask first.
    if ((f.maintenanceMode && !config.maintenanceMode) || (f.forceUpdate && !config.forceUpdate)) return setConfirming(true);
    save.mutate();
  }

  return (
    <>
      <Modal open={!confirming} wide onClose={onClose} title={`${label} app`}
        actions={<>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={submit}>{save.isPending ? 'Saving…' : 'Save'}</button>
        </>}>
        <div className="stack">
          <div className="grid-2">
            <Field label="Latest version" htmlFor="v-latest" hint="e.g. 1.2.0">
              <input id="v-latest" className="input adm-mono" value={f.latestVersion} onChange={(e) => set('latestVersion', e.target.value)} />
            </Field>
            <Field label="Oldest version allowed" htmlFor="v-min" hint="Older apps must update.">
              <input id="v-min" className="input adm-mono" value={f.minSupportedVersion} onChange={(e) => set('minSupportedVersion', e.target.value)} />
            </Field>
          </div>
          <div className="row between" style={{ gap: 12 }}>
            <div>
              <p className="bold small">Require the update</p>
              <p className="tiny muted">People on an older version can't continue until they update.</p>
            </div>
            <Switch label="Require the update" checked={f.forceUpdate} onChange={(v) => set('forceUpdate', v)} />
          </div>
          <Field label="Update title" htmlFor="v-ut">
            <input id="v-ut" className="input" value={f.updateTitle} onChange={(e) => set('updateTitle', e.target.value)} maxLength={150} />
          </Field>
          <Field label="Update message" htmlFor="v-um">
            <textarea id="v-um" className="textarea" rows={2} value={f.updateMessage} onChange={(e) => set('updateMessage', e.target.value)} maxLength={500} />
          </Field>
          <Field label="Update link" htmlFor="v-url" hint="Store page or download link (https).">
            <input id="v-url" className="input" type="url" value={f.updateUrl} onChange={(e) => set('updateUrl', e.target.value)} maxLength={500} />
          </Field>
          <hr className="sep" style={{ margin: '4px 0' }} />
          <div className="row between" style={{ gap: 12 }}>
            <div>
              <p className="bold small">Maintenance mode</p>
              <p className="tiny muted">Shows the maintenance message instead of the app on {label}.</p>
            </div>
            <Switch label="Maintenance mode" checked={f.maintenanceMode} onChange={(v) => set('maintenanceMode', v)} />
          </div>
          <Field label="Maintenance title" htmlFor="v-mt">
            <input id="v-mt" className="input" value={f.maintenanceTitle} onChange={(e) => set('maintenanceTitle', e.target.value)} maxLength={150} />
          </Field>
          <Field label="Maintenance message" htmlFor="v-mm">
            <textarea id="v-mm" className="textarea" rows={2} value={f.maintenanceMessage} onChange={(e) => set('maintenanceMessage', e.target.value)} maxLength={500} />
          </Field>
          {error && <Banner tone="danger">{error}</Banner>}
        </div>
      </Modal>
      <Confirm
        open={confirming}
        title={f.maintenanceMode && !config.maintenanceMode ? `Turn on maintenance for ${label}?` : `Require the update on ${label}?`}
        message={
          f.maintenanceMode && !config.maintenanceMode
            ? `Everyone using the ${label} app will see the maintenance message and can't use the app until you turn it off.`
            : `Everyone on ${label} older than ${f.minSupportedVersion.trim()} will have to update before they can continue.`
        }
        confirm="Yes, save"
        danger
        busy={save.isPending}
        onClose={() => setConfirming(false)}
        onConfirm={() => save.mutate()}
      />
    </>
  );
}

// ------------------------------------------------------------------ storage self-test

function StorageCheck() {
  const [result, setResult] = useState<(StorageHealth & { at: string }) | null>(null);
  const run = useMutation({
    mutationFn: () => api.get<StorageHealth>('/academy/storage/health'),
    onSuccess: (d) => setResult({ ...d, at: new Date().toISOString() }),
    onError: (e) => setResult({ ok: false, error: errorText(e), at: new Date().toISOString() }),
  });
  return (
    <div id="tools-storage" style={{ scrollMarginTop: 16 }}>
      <Section title="Video storage">
        <Card>
          <p className="small muted">Saves a tiny test file, reads it back, and deletes it, to prove lesson and practice videos can be stored on this server.</p>
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} disabled={run.isPending} onClick={() => run.mutate()}>
            <RefreshCw size={15} /> {run.isPending ? 'Checking…' : result ? 'Run again' : 'Run storage test'}
          </button>
          {result && (
            <div style={{ marginTop: 14 }} aria-live="polite">
              <Banner tone={result.ok ? 'ok' : 'danger'}>
                {result.ok ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
                <span>
                  <b>{result.ok ? 'Working' : 'Not working'}</b> · {storageLabel(result.store)}
                  <br />
                  {result.ok
                    ? `Test file saved and read in ${result.millis} ms · max ${result.maxUploadMb} MB per video`
                    : scrubPaths(result.error) || 'Unknown error'}
                </span>
              </Banner>
              <p className="tiny muted" style={{ marginTop: 6 }}>Checked {dateTime(result.at)}</p>
            </div>
          )}
        </Card>
      </Section>
    </div>
  );
}
