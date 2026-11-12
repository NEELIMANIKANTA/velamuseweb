// "Product lines": the brands and lines a salon works with. The consultation AI suggests formulas and
// products only from these; the hand-written analysis offers them as suggestions.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Plus, Save, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import {
  categoryLabel, fetchProductLines, PRODUCT_CATEGORIES, productLinesKey, saveProductLines, type ProductLine,
} from './productLines';
import './consult.css';

interface SalonOption { salonId: number; name: string }

export default function ProductLines() {
  const { user } = useAuth();
  const role = user?.activeRole;
  const isAdmin = role === 'ROLE_ADMIN';
  const isManager = role === 'ROLE_MANAGER';
  const salons = useQuery({ queryKey: ['consult', 'pl-salons'], queryFn: () => api.get<SalonOption[]>('/salons?active=true'), enabled: isAdmin });
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    if (isAdmin && picked == null && salons.data?.length) setPicked(salons.data[0].salonId);
  }, [isAdmin, picked, salons.data]);
  const salonId = isAdmin ? picked : user?.salonId ?? null;

  if (!isAdmin && !isManager) {
    return <Empty title="Managers only" message="The salon manager or an admin sets the product lines." />;
  }

  return (
    <div style={{ maxWidth: 900 }}>
      <PageHeader eyebrow={isAdmin ? 'Admin' : user?.salonName ?? undefined} title="Product lines"
        sub="The brands and lines your salon uses. The consultation AI suggests formulas and products only from these." />
      {isAdmin && (
        <Card style={{ marginBottom: 16 }}>
          {salons.isLoading ? <Spinner /> : salons.error ? <ErrorState error={errorText(salons.error)} onRetry={() => salons.refetch()} /> : (
            <Field label="Salon" htmlFor="pl-salon">
              <select id="pl-salon" className="select" value={picked ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
                {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
              </select>
            </Field>
          )}
        </Card>
      )}
      {salonId == null ? (
        isAdmin ? null : <Empty title="No salon" message="Your account isn't linked to a salon yet." />
      ) : (
        <Editor key={salonId} salonId={salonId} />
      )}
    </div>
  );
}

function Editor({ salonId }: { salonId: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: productLinesKey(salonId), queryFn: () => fetchProductLines(salonId) });
  const [lines, setLines] = useState<ProductLine[] | null>(null);
  const [brand, setBrand] = useState('');
  const [line, setLine] = useState('');
  const [category, setCategory] = useState('COLOR');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (q.data && lines == null) setLines(q.data.lines ?? []);
  }, [q.data, lines]);

  const save = useMutation({
    mutationFn: (list: ProductLine[]) => saveProductLines(salonId, list),
    onSuccess: (d) => {
      setError(null);
      setLines(d?.lines ?? []);
      qc.setQueryData(productLinesKey(salonId), d);
      qc.invalidateQueries({ queryKey: ['consult', 'productLines'] });
      toast('Product lines saved');
    },
    onError: (e) => {
      setError(errorText(e));
      toast(errorText(e), true);
    },
  });

  if (q.isLoading || lines == null) return q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : <Spinner />;
  const categories = q.data?.categories?.length ? q.data.categories : PRODUCT_CATEGORIES;
  const saved = JSON.stringify(q.data?.lines ?? []) === JSON.stringify(lines);
  const dup = lines.some((l) => l.brand.trim().toLowerCase() === brand.trim().toLowerCase() && l.line.trim().toLowerCase() === line.trim().toLowerCase() && l.category === category);

  function add() {
    if (!brand.trim() || !line.trim()) return setError('Enter both the brand and the line.');
    if (dup) return setError('That line is already in the list.');
    setError(null);
    setLines((l) => [...(l ?? []), { brand: brand.trim(), line: line.trim(), category }]);
    setLine('');
  }

  return (
    <div className="stack-lg">
      <Section title="Add a line">
        <Card>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <div className="grid-3">
              <Field label="Brand" htmlFor="pl-brand">
                <input id="pl-brand" className="input" value={brand} maxLength={80} onChange={(e) => setBrand(e.target.value)} placeholder="e.g., Wella" />
              </Field>
              <Field label="Line" htmlFor="pl-line">
                <input id="pl-line" className="input" value={line} maxLength={80} onChange={(e) => setLine(e.target.value)} placeholder="e.g., Koleston Perfect" />
              </Field>
              <Field label="Category" htmlFor="pl-cat">
                <select id="pl-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {categories.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                </select>
              </Field>
            </div>
            <button type="submit" className="btn btn-ghost" style={{ justifySelf: 'start' }}><Plus size={16} /> Add to list</button>
          </form>
        </Card>
      </Section>

      {error && <Banner tone="danger">{error}</Banner>}

      <Section title="Your lines" count={lines.length}>
        {lines.length === 0 ? (
          <Empty icon={<Package size={36} />} title="No product lines yet" message="Without a list, the AI can suggest any brand." />
        ) : (
          <div className="list">
            {lines.map((l, i) => (
              <div key={`${l.brand}-${l.line}-${l.category}-${i}`} className="list-row between">
                <div style={{ minWidth: 0 }}>
                  <p className="bold ellipsis">{l.brand} {l.line}</p>
                  <Pill tone="neutral">{categoryLabel(l.category)}</Pill>
                </div>
                <button type="button" className="icon-btn" aria-label={`Remove ${l.brand} ${l.line}`} onClick={() => setLines((x) => (x ?? []).filter((_, j) => j !== i))}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>

      <div className="row wrap between">
        <p className="tiny muted">{q.data?.updatedAt ? `Last saved ${dateTime(q.data.updatedAt)}${q.data.updatedBy ? ` by ${q.data.updatedBy}` : ''}` : 'Not saved yet'}</p>
        <div className="row wrap">
          {!saved && <button type="button" className="btn btn-text" onClick={() => { setLines(q.data?.lines ?? []); setError(null); }}>Undo changes</button>}
          <button type="button" className="btn btn-primary" disabled={save.isPending || saved} onClick={() => save.mutate(lines)}>
            <Save size={16} /> {save.isPending ? 'Saving…' : saved ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
