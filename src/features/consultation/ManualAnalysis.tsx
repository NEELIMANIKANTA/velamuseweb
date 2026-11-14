// Step 07 written by hand: one form for every result (also used to edit an AI result), plus the list
// and risk editors the supervisor review reuses.
import { useRef } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Card, Field } from '@/components/ui';
import { BUCKET_KEYS, BUCKET_TITLES, SEVERITIES, type Conflict, type ConflictResolution, type ManualAnalysis } from './model';
import { ConflictConfirm } from './Agreed';
import { PlantNote } from './PlantNote';

/** Editable list of short texts: one box per item, remove buttons, and an Add button. */
export function ListField({ id, label, hint, items, onChange, addLabel, placeholder, multiline, suggestions }: {
  id: string; label: string; hint?: string; items: string[]; onChange: (items: string[]) => void; addLabel: string; placeholder?: string; multiline?: boolean;
  /** Offered while typing (e.g. the salon's product lines). */
  suggestions?: string[];
}) {
  const listId = suggestions?.length ? `${id}-suggest` : undefined;
  const box = useRef<HTMLDivElement>(null);
  const add = () => {
    onChange([...items, '']);
    // Focus the new box once it is drawn.
    window.setTimeout(() => {
      const all = box.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.cs-lf-row .input, .cs-lf-row .textarea');
      all?.[all.length - 1]?.focus();
    }, 0);
  };
  return (
    <div className="field" ref={box}>
      <span className="cs-lf-label" id={`${id}-label`}>{label}</span>
      {hint && <span className="hint" style={{ marginTop: -2 }}>{hint}</span>}
      <div className="stack" style={{ gap: 6 }} role="group" aria-labelledby={`${id}-label`}>
        {items.length === 0 && <p className="small muted">Nothing yet.</p>}
        {items.map((x, i) => (
          <div key={i} className="cs-lf-row">
            {multiline ? (
              <textarea className="textarea" rows={2} aria-label={`${label} ${i + 1}`} value={x} placeholder={placeholder}
                onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} />
            ) : (
              <input className="input" aria-label={`${label} ${i + 1}`} value={x} placeholder={placeholder} list={listId}
                onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} />
            )}
            <button type="button" className="icon-btn" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: 'start', marginTop: 6 }} onClick={add}><Plus size={15} /> {addLabel}</button>
      {listId && (
        <>
          <span className="hint">Your salon's product lines are suggested as you type.</span>
          <datalist id={listId}>{suggestions!.map((x) => <option key={x} value={x} />)}</datalist>
        </>
      )}
    </div>
  );
}

/** Risks in the same shape the AI returns: title, severity, what it means, what to do. */
export function ConflictsField({ id, items, onChange }: { id: string; items: Conflict[]; onChange: (items: Conflict[]) => void }) {
  const put = (i: number, patch: Partial<Conflict>) => onChange(items.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="field">
      <span className="cs-lf-label">Risks and conflicts</span>
      <div className="stack" style={{ gap: 8 }}>
        {items.length === 0 && <p className="small muted">No risks noted.</p>}
        {items.map((c, i) => (
          <div key={i} className="cs-risk-edit">
            <div className="cs-risk-edit-top">
              <input className="input" aria-label={`Risk ${i + 1} title`} placeholder="Short title" value={c.title} onChange={(e) => put(i, { title: e.target.value })} />
              <select className="select" aria-label={`Risk ${i + 1} level`} value={SEVERITIES.includes(c.severity as (typeof SEVERITIES)[number]) ? c.severity : 'Notice'}
                onChange={(e) => put(i, { severity: e.target.value })}>
                {SEVERITIES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
              <button type="button" className="icon-btn" aria-label={`Remove risk ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
            <textarea className="textarea" rows={2} aria-label={`Risk ${i + 1}: what it means`} placeholder="What it means" value={c.desc} onChange={(e) => put(i, { desc: e.target.value })} />
            <textarea className="textarea" rows={2} aria-label={`Risk ${i + 1}: what to do`} placeholder="What to do about it" value={c.action} onChange={(e) => put(i, { action: e.target.value })} />
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: 'start', marginTop: 6 }} id={`${id}-add`}
        onClick={() => onChange([...items, { title: '', severity: 'Warning', desc: '', action: '' }])}><Plus size={15} /> Add a risk</button>
    </div>
  );
}

/** The whole analysis as one form. Nothing here is required. */
export function ManualAnalysisForm({ value, onChange, onSave, onCancel, editingAi, productSuggestions, resolutions, onResolutions }: {
  value: ManualAnalysis; onChange: (v: ManualAnalysis) => void; onSave: () => void; onCancel?: () => void; editingAi: boolean;
  productSuggestions?: string[];
  /** Conflicts talked through with the client (step 07): shown under the risks when given. */
  resolutions?: ConflictResolution[]; onResolutions?: (list: ConflictResolution[]) => void;
}) {
  const v = value;
  const put = (patch: Partial<ManualAnalysis>) => onChange({ ...v, ...patch });
  return (
    <Card className="cs-manual">
      <div className="stack-lg">
        <div>
          <p className="cs-label" style={{ margin: 0 }}>{editingAi ? 'Edit the analysis' : 'Write the analysis'}</p>
          <p className="small muted">
            {editingAi ? 'Change anything the AI wrote. Your version is what the client sees.' : 'Filled in from the salon safety rules. Change anything, then save.'}
          </p>
        </div>

        <section className="stack" aria-labelledby="ma-h1">
          <h3 className="cs-ma-h" id="ma-h1">Score and risks</h3>
          <div className="field">
            <div className="row between">
              <label htmlFor="ma-score">Clarity score (0–100)</label>
              <input className="input num" style={{ width: 86 }} type="number" min={0} max={100} aria-label="Clarity score number" value={v.clarityScore}
                onChange={(e) => put({ clarityScore: Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0))) })} />
            </div>
            <input id="ma-score" className="cs-range" type="range" min={0} max={100} step={1} value={v.clarityScore} onChange={(e) => put({ clarityScore: Number(e.target.value) })} />
            <span className="hint">How well the client's wish fits their hair. 85+ is a good fit, under 70 needs a talk.</span>
          </div>
          <ConflictsField id="ma-risks" items={v.conflicts} onChange={(conflicts) => put({ conflicts })} />
          {resolutions && onResolutions && v.conflicts.some((c) => c.title.trim()) && (
            <div className="stack" style={{ gap: 8 }}>
              <span className="cs-lf-label">Confirm with the client</span>
              {v.conflicts.filter((c, i, all) => c.title.trim() && all.findIndex((x) => x.title.trim().toLowerCase() === c.title.trim().toLowerCase()) === i).map((c, i) => (
                <div key={`${c.title}-${i}`} className="stack" style={{ gap: 6 }}>
                  <p className="small bold">{c.title.trim()} <span className="muted">({c.severity})</span></p>
                  <ConflictConfirm c={{ ...c, title: c.title.trim() }} idx={500 + i} list={resolutions} onChange={onResolutions} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="stack" aria-labelledby="ma-h2">
          <h3 className="cs-ma-h" id="ma-h2">Today's plan</h3>
          <Field label="Agreed formula" htmlFor="ma-formula">
            <textarea id="ma-formula" className="textarea" rows={2} value={v.agreedFormula} onChange={(e) => put({ agreedFormula: e.target.value })}
              placeholder="e.g., 20 vol 1:2 with bond builder, toner 8/73" />
          </Field>
          <Field label="In-chair plan" htmlFor="ma-today">
            <textarea id="ma-today" className="textarea" rows={3} value={v.whatToDoToday} onChange={(e) => put({ whatToDoToday: e.target.value })}
              placeholder="The steps you will do today" />
          </Field>
          <ListField id="ma-products" label="Prescribed products" items={v.prescribedProducts} onChange={(prescribedProducts) => put({ prescribedProducts })} addLabel="Add a product"
            suggestions={productSuggestions} />
          <Field label="Maintenance cycle" htmlFor="ma-maint">
            <input id="ma-maint" className="input" value={v.maintenanceCycle} onChange={(e) => put({ maintenanceCycle: e.target.value })} placeholder="e.g., Salon visit every 8–10 weeks" />
          </Field>
        </section>

        <section className="stack" aria-labelledby="ma-h3">
          <h3 className="cs-ma-h" id="ma-h3">Findings and home care</h3>
          <ListField id="ma-issues" label="Issues present" items={v.issuesPresent} onChange={(issuesPresent) => put({ issuesPresent })} addLabel="Add an issue" multiline />
          <ListField id="ma-treat" label="At-home treatments" items={v.treatmentSuggestions} onChange={(treatmentSuggestions) => put({ treatmentSuggestions })} addLabel="Add a treatment" multiline />
          <ListField id="ma-diet" label="Food and nutrition advice" items={v.dietSuggestions} onChange={(dietSuggestions) => put({ dietSuggestions })} addLabel="Add advice" multiline
            placeholder="e.g. Lentils and tofu for plant protein" />
          <PlantNote items={v.dietSuggestions} />
        </section>

        <section className="stack" aria-labelledby="ma-h4">
          <h3 className="cs-ma-h" id="ma-h4">For the client</h3>
          <Field label="Client summary" htmlFor="ma-sum" hint="2–3 plain sentences the client will read.">
            <textarea id="ma-sum" className="textarea" rows={3} value={v.clientSummary} onChange={(e) => put({ clientSummary: e.target.value })} />
          </Field>
          <div className="grid-2">
            {BUCKET_KEYS.map((k, i) => (
              <Field key={k} label={`${String(i + 1).padStart(2, '0')} • ${BUCKET_TITLES[k]}`} htmlFor={`ma-b-${k}`}>
                <textarea id={`ma-b-${k}`} className="textarea" rows={2} value={v.buckets[k]} onChange={(e) => put({ buckets: { ...v.buckets, [k]: e.target.value } })} />
              </Field>
            ))}
          </div>
          <Field label="Stylist conclusion (optional)" htmlFor="ma-concl" hint="If filled, the client sees this instead of the summary.">
            <textarea id="ma-concl" className="textarea" rows={3} value={v.stylistConclusion} onChange={(e) => put({ stylistConclusion: e.target.value })} />
          </Field>
        </section>

        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
          {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
          <button type="button" className="btn btn-primary" onClick={onSave}><Save size={17} /> Save analysis</button>
        </div>
      </div>
    </Card>
  );
}
