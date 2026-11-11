import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Info, ListChecks, Lock, Plus, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { Banner, Card, Chips, Confirm, Empty, ErrorState, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import './admin.css';

/** One choice in a list (risk and note only for the chemical-history list). */
interface OptItem {
  label: string;
  risk?: string | null;
  desc?: string | null;
}

/** GET /consultation-options -> lists[] */
interface OptList {
  key: string;
  title: string;
  step: number;
  audience: 'all' | 'women' | 'men';
  withRisk: boolean;
  items: OptItem[];
  defaultItems: OptItem[];
  locked: string[];
  customized: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

const STEPS: Record<number, string> = { 1: 'Start', 2: 'Vision', 3: 'Inspiration', 4: 'Lifestyle', 5: 'Hair history', 6: 'Assessment' };
const AUDIENCE: Record<OptList['audience'], string> = { all: 'All', women: 'Women', men: 'Men' };
const RISKS = ['Critical', 'High', 'Medium', 'Low', 'Safe'];
const MAX_ITEMS = 40;
const MAX_LABEL = 80;

type StepFilter = 'all' | '1' | '2' | '3' | '4' | '5' | '6';

const enc = encodeURIComponent;

/** Admin: the choice lists staff pick from in consultation steps 1-6. */
export default function ConsultOptions() {
  const { user } = useAuth();
  const [step, setStep] = useState<StepFilter>('all');
  const q = useQuery({
    queryKey: ['admin', 'consult-options'],
    queryFn: () => api.get<{ lists: OptList[] }>('/consultation-options'),
    enabled: hasRole(user, 'ROLE_ADMIN'),
  });
  const groups = useMemo(() => {
    const lists = q.data?.lists ?? [];
    const by = new Map<number, OptList[]>();
    for (const l of lists) by.set(l.step, [...(by.get(l.step) ?? []), l]);
    return [...by.entries()].sort((a, b) => a[0] - b[0]);
  }, [q.data]);

  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="Only admins can change the consultation questions." />;

  const changed = (q.data?.lists ?? []).filter((l) => l.customized).length;
  const shown = groups.filter(([n]) => step === 'all' || String(n) === step);

  return (
    <>
      <PageHeader eyebrow="Admin" title="Consultation questions" sub="The choices staff pick from in steps 1 to 6 of a consultation." />
      <Banner tone="info">
        <Info size={18} aria-hidden="true" />
        <span>Changes apply to new consultations. The AI and safety rules read these words, so keep meanings clear.</span>
      </Banner>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : (
        <>
          <div className="row wrap between" style={{ gap: 10, margin: '16px 0 4px' }}>
            <Chips<StepFilter> label="Show step" value={step} onChange={setStep}
              options={[{ value: 'all', label: 'All steps' }, ...Object.entries(STEPS).map(([n, t]) => ({ value: n as StepFilter, label: `${n} ${t}` }))]} />
            {changed > 0 && <Pill tone="info">{changed} changed</Pill>}
          </div>
          {shown.length === 0 ? <Empty icon={<ListChecks size={36} />} title="No lists" message="The server sent no lists for this step." /> : shown.map(([n, lists]) => (
            <Section key={n} title={`Step ${n} · ${STEPS[n] ?? ''}`} count={lists.length}>
              <div className="stack">
                {lists.map((l) => <ListCard key={`${l.key}|${l.updatedAt ?? ''}|${l.customized}|${l.items.length}`} list={l} />)}
              </div>
            </Section>
          ))}
        </>
      )}
    </>
  );
}

interface Row {
  id: number;
  label: string;
  risk: string;
  desc: string;
  /** The saved label (locked items keep it). */
  orig?: string;
}

let seq = 0;
const toRows = (items: OptItem[]): Row[] => items.map((i) => ({ id: ++seq, label: i.label, risk: i.risk ?? '', desc: i.desc ?? '', orig: i.label }));
const clean = (rows: Row[], withRisk: boolean): OptItem[] =>
  rows
    .filter((r) => r.label.trim())
    .map((r) => (withRisk ? { label: r.label.trim(), risk: r.risk || null, desc: r.desc.trim() || null } : { label: r.label.trim() }));

function ListCard({ list }: { list: OptList }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>(() => toRows(list.items));
  const [add, setAdd] = useState('');
  const [resetting, setResetting] = useState(false);
  const locked = new Set(list.locked ?? []);
  const isLocked = (r: Row) => !!r.orig && locked.has(r.orig);
  const savedItems = clean(toRows(list.items), list.withRisk);
  const dirty = JSON.stringify(clean(rows, list.withRisk)) !== JSON.stringify(savedItems);
  const headId = `opt-${list.key.replace(/\W/g, '-')}`;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'consult-options'] });
    qc.invalidateQueries({ queryKey: ['consult', 'options'] });
  };
  const save = useMutation({
    mutationFn: () => api.put<OptList>(`/consultation-options/${enc(list.key)}`, { items: clean(rows, list.withRisk) }),
    onSuccess: () => {
      toast(`"${list.title}" saved.`);
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const reset = useMutation({
    mutationFn: () => api.del<unknown>(`/consultation-options/${enc(list.key)}`),
    onSuccess: () => {
      setResetting(false);
      toast(`"${list.title}" is back to the default list.`);
      refresh();
    },
    onError: (e) => {
      setResetting(false);
      toast(errorText(e), true);
    },
  });

  const put = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const id = rows[i].id;
    setRows((rs) => {
      const n = [...rs];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
    // Keep keyboard focus on the item that moved.
    window.setTimeout(() => {
      const atEdge = (dir === -1 && j === 0) || (dir === 1 && j === rows.length - 1);
      document.getElementById(`${headId}-${id}-${atEdge ? (dir === -1 ? 'down' : 'up') : dir === -1 ? 'up' : 'down'}`)?.focus();
    }, 0);
  };
  const addRow = () => {
    const v = add.trim();
    if (!v) return;
    if (rows.some((r) => r.label.trim().toLowerCase() === v.toLowerCase())) return toast('That choice is already in the list.', true);
    setRows((rs) => [...rs, { id: ++seq, label: v.slice(0, MAX_LABEL), risk: list.withRisk ? 'Medium' : '', desc: '' }]);
    setAdd('');
  };

  return (
    <Card>
      <button type="button" className="adm-opt-head" aria-expanded={open} aria-controls={`${headId}-body`} onClick={() => setOpen((o) => !o)}>
        <span style={{ minWidth: 0 }}>
          <span className="bold" style={{ display: 'block' }}>{list.title}</span>
          <span className="row wrap" style={{ gap: 6, marginTop: 4 }}>
            <Pill tone="neutral">{AUDIENCE[list.audience] ?? 'All'}</Pill>
            <span className="tiny muted">{list.items.length} choices</span>
            {list.customized && <Pill tone="info">Changed</Pill>}
            {dirty && <Pill tone="warn">Not saved</Pill>}
          </span>
        </span>
        {open ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
      </button>

      {open && (
        <div id={`${headId}-body`} className="stack" style={{ marginTop: 14 }}>
          {list.customized && (list.updatedBy || list.updatedAt) && (
            <p className="tiny muted">Changed{list.updatedBy ? ` by ${list.updatedBy}` : ''}{list.updatedAt ? ` on ${dateTime(list.updatedAt)}` : ''}.</p>
          )}
          {locked.size > 0 && (
            <p className="small muted row" style={{ gap: 6 }}><Lock size={14} aria-hidden="true" /> Locked choices are used by the app's rules. They can be moved but not renamed or removed.</p>
          )}
          <ol className="adm-opt-list" aria-label={`${list.title} choices`}>
            {rows.map((r, i) => {
              const lockedRow = isLocked(r);
              const name = r.label.trim() || `choice ${i + 1}`;
              return (
                <li key={r.id} className="adm-opt-row">
                  <span className="n" aria-hidden="true">{i + 1}</span>
                  <div className="main">
                    <div className="adm-opt-label">
                      {lockedRow && <Lock size={15} aria-label="Locked" style={{ color: 'var(--bronze)', flex: '0 0 auto' }} />}
                      <input className="input" aria-label={`Choice ${i + 1}${lockedRow ? ' (locked)' : ''}`} value={r.label} maxLength={MAX_LABEL}
                        readOnly={lockedRow} aria-readonly={lockedRow} onChange={(e) => put(r.id, { label: e.target.value })} />
                    </div>
                    {list.withRisk && (
                      <div className="adm-opt-extra">
                        <select className="select" aria-label={`Risk for ${name}`} value={r.risk} onChange={(e) => put(r.id, { risk: e.target.value })}>
                          <option value="">No risk level</option>
                          {RISKS.map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                        <input className="input" aria-label={`Note for ${name}`} placeholder="Short note for staff" value={r.desc} maxLength={300}
                          onChange={(e) => put(r.id, { desc: e.target.value })} />
                      </div>
                    )}
                  </div>
                  <div className="acts">
                    <button type="button" className="icon-btn" id={`${headId}-${r.id}-up`} aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                    <button type="button" className="icon-btn" id={`${headId}-${r.id}-down`} aria-label={`Move ${name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                    <button type="button" className="icon-btn" aria-label={lockedRow ? `${name} is locked` : `Remove ${name}`} disabled={lockedRow}
                      title={lockedRow ? "Locked: the app's rules use this choice" : undefined}
                      onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><Trash2 size={16} /></button>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="adm-keyrow">
            <input className="input" aria-label={`Add a choice to ${list.title}`} placeholder="New choice" value={add} maxLength={MAX_LABEL}
              disabled={rows.length >= MAX_ITEMS} onChange={(e) => setAdd(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRow(); } }} />
            <button type="button" className="btn btn-ghost" disabled={!add.trim() || rows.length >= MAX_ITEMS} onClick={addRow}><Plus size={16} /> Add</button>
          </div>
          {rows.length >= MAX_ITEMS && <p className="tiny muted">A list can have up to {MAX_ITEMS} choices.</p>}

          <div className="row wrap between" style={{ gap: 8 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              {list.customized && (
                <button type="button" className="btn btn-text btn-sm" disabled={reset.isPending} onClick={() => setResetting(true)}><RotateCcw size={15} /> Reset to default</button>
              )}
              {dirty && <button type="button" className="btn btn-text btn-sm" onClick={() => setRows(toRows(list.items))}><Undo2 size={15} /> Undo changes</button>}
            </div>
            <button type="button" className="btn btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
              <Save size={16} /> {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <Confirm open={resetting} title="Reset to default?" confirm="Reset" danger busy={reset.isPending}
        message={`"${list.title}" goes back to the built-in ${list.defaultItems?.length ?? ''} choices. Your changes to this list are removed.`}
        onConfirm={() => reset.mutate()} onClose={() => setResetting(false)} />
    </Card>
  );
}
