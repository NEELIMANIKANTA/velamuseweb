/*
 * Marketplace Admin: review educators' courses before they go live, approve educators (and their fee),
 * manage categories, see every sale (refund), give a course without payment, and set the Vela Muse fee.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { longDate } from '@/lib/format';
import { Banner, Card, Chips, Confirm, Field, Load, Modal, Pill, Section, Stat, Switch, useToast } from '@/components/ui';
import { useSalons } from '../manager/shared';
import { CourseGrid, MQK, money, statusTone, type Category, type CourseCard, type Educator, type MarketHome, type Sale } from './shared';

type Part = 'review' | 'courses' | 'educators' | 'categories' | 'sales' | 'give' | 'fee';

export function MarketAdmin({ h }: { h: MarketHome }) {
  const [part, setPart] = useState<Part>('review');
  return (
    <div className="stack">
      <Chips label="Admin" value={part} onChange={setPart} options={[
        { value: 'review', label: `To review${h.toReview ? ` (${h.toReview})` : ''}` },
        { value: 'educators', label: `Educators${h.applications ? ` (${h.applications} new)` : ''}` },
        { value: 'courses', label: 'All courses' },
        { value: 'sales', label: 'Sales' },
        { value: 'give', label: 'Give a course' },
        { value: 'categories', label: 'Categories' },
        { value: 'fee', label: 'Fee' },
      ]} />
      {part === 'review' && <Review />}
      {part === 'courses' && <AllCourses />}
      {part === 'educators' && <EducatorsAdmin />}
      {part === 'categories' && <Categories />}
      {part === 'sales' && <Sales />}
      {part === 'give' && <Give />}
      {part === 'fee' && <Fee />}
    </div>
  );
}

// ------------------------------------------------------------------ review

function Review() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'admin-courses', 'IN_REVIEW'], queryFn: () => api.get<CourseCard[]>('/market/admin/courses?status=IN_REVIEW') });
  const [sending, setSending] = useState<CourseCard | null>(null);
  const [note, setNote] = useState('');
  const publish = useMutation({
    mutationFn: (id: number) => api.post(`/market/admin/courses/${id}/publish`),
    onSuccess: () => { toast('Published. The educator has been told.'); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  const back = useMutation({
    mutationFn: () => api.post(`/market/admin/courses/${sending!.id}/send-back`, { note: note.trim() }),
    onSuccess: () => { toast('Sent back with your note'); setSending(null); setNote(''); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <>
      <p className="small muted">Educators' courses wait here before they go live. Open one to watch its steps, then publish it or send it back with a note.</p>
      <Load q={q}>
        {(l) => (
          <CourseGrid list={l} empty={<p className="muted">Nothing to review.</p>}
            extra={(c) => (
              <div className="row" style={{ gap: 6, marginTop: 4 }} onClick={(e) => e.preventDefault()}>
                <button className="btn btn-primary btn-sm" disabled={publish.isPending} onClick={() => publish.mutate(c.id)}>Publish</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setSending(c)}>Send back</button>
              </div>
            )} />
        )}
      </Load>
      <Modal open={!!sending} onClose={() => setSending(null)} title={`Send back “${sending?.title ?? ''}”`}
        actions={<><button className="btn btn-ghost" onClick={() => setSending(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={!note.trim() || back.isPending} onClick={() => back.mutate()}>Send back</button></>}>
        <Field label="What should they change?" htmlFor="sb-note"><textarea id="sb-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Modal>
    </>
  );
}

function AllCourses() {
  const [status, setStatus] = useState('');
  const q = useQuery({ queryKey: [...MQK, 'admin-courses', status], queryFn: () => api.get<CourseCard[]>(`/market/admin/courses${status ? `?status=${status}` : ''}`) });
  return (
    <div className="stack">
      <select className="select" style={{ width: 'auto' }} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">Every status</option>
        <option value="PUBLISHED">Published</option>
        <option value="IN_REVIEW">Waiting for review</option>
        <option value="DRAFT">Draft</option>
        <option value="SENT_BACK">Sent back</option>
        <option value="ARCHIVED">Retired</option>
      </select>
      <Load q={q}>
        {(l) => <CourseGrid list={l} to={(c) => (c.educatorId == null ? `/app/marketplace/teach/${c.id}` : `/app/marketplace/${c.id}`)}
          extra={(c) => <p className="tiny muted">{c.learners ?? 0} learners{c.createdByName ? ` · made by ${c.createdByName}` : ''}</p>} />}
      </Load>
    </div>
  );
}

// ------------------------------------------------------------------ educators

function EducatorsAdmin() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'admin-educators'], queryFn: () => api.get<Educator[]>('/market/admin/educators') });
  const [asking, setAsking] = useState<{ e: Educator; action: 'decline' | 'suspend' } | null>(null);
  const [note, setNote] = useState('');
  const [fee, setFee] = useState<Educator | null>(null);
  const [feeValue, setFeeValue] = useState('');
  const act = useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: string; note?: string }) => api.post(`/market/admin/educators/${id}/${action}`, { note: note ?? null }),
    onSuccess: () => { toast('Done. They have been told.'); setAsking(null); setNote(''); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  const saveFee = useMutation({
    mutationFn: () => api.put(`/market/admin/educators/${fee!.id}/fee`, { feePercent: feeValue === '' ? null : Number(feeValue) }),
    onSuccess: () => { toast('Fee saved'); setFee(null); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  const label = { APPLIED: 'Applied', APPROVED: 'Approved', DECLINED: 'Declined', SUSPENDED: 'Paused' } as const;
  return (
    <>
      <Load q={q}>
        {(l) =>
          l.length === 0 ? <p className="muted">No educators have applied yet.</p> : (
            <div className="stack">
              {l.map((e) => (
                <Card key={e.id}>
                  <div className="stack" style={{ gap: 6 }}>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <p className="bold grow">{e.displayName}</p>
                      {e.status && <Pill tone={statusTone(e.status)}>{label[e.status]}</Pill>}
                      {e.status === 'APPROVED' && <Pill tone={e.payoutsReady ? 'ok' : 'neutral'}>{e.payoutsReady ? 'Payouts ready' : 'No payouts yet'}</Pill>}
                    </div>
                    {e.headline && <p className="small">{e.headline}</p>}
                    {e.bio && <p className="small muted mk-body">{e.bio}</p>}
                    <p className="tiny muted">{[e.email, e.specialties, e.website, e.createdAt && `Applied ${longDate(e.createdAt)}`].filter(Boolean).join(' · ')}</p>
                    {e.reviewNote && <p className="tiny">Note: {e.reviewNote}</p>}
                    <p className="tiny">Vela Muse fee: {e.feePercent}%{e.ownFee != null ? ' (own fee)' : ' (standard)'}</p>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      {e.status === 'APPLIED' && <button className="btn btn-primary btn-sm" onClick={() => act.mutate({ id: e.id, action: 'approve' })}>Approve</button>}
                      {e.status === 'APPLIED' && <button className="btn btn-ghost btn-sm" onClick={() => setAsking({ e, action: 'decline' })}>Decline</button>}
                      {e.status === 'APPROVED' && <button className="btn btn-ghost btn-sm" onClick={() => setAsking({ e, action: 'suspend' })}>Pause</button>}
                      {(e.status === 'SUSPENDED' || e.status === 'DECLINED') && <button className="btn btn-ghost btn-sm" onClick={() => act.mutate({ id: e.id, action: 'restore' })}>Approve</button>}
                      <button className="btn btn-text btn-sm" onClick={() => { setFee(e); setFeeValue(e.ownFee != null ? String(e.ownFee) : ''); }}>Set fee</button>
                      <Link to={`/app/marketplace/educators/${e.id}`} className="btn btn-text btn-sm">Public page</Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )
        }
      </Load>
      <Modal open={!!asking} onClose={() => setAsking(null)} title={asking?.action === 'decline' ? `Decline ${asking?.e.displayName}?` : `Pause ${asking?.e.displayName}?`}
        actions={<><button className="btn btn-ghost" onClick={() => setAsking(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={(asking?.action === 'decline' && !note.trim()) || act.isPending}
            onClick={() => asking && act.mutate({ id: asking.e.id, action: asking.action, note: note.trim() })}>{asking?.action === 'decline' ? 'Decline' : 'Pause'}</button></>}>
        <div className="stack">
          {asking?.action === 'suspend' && <p className="small muted">They can't create or change courses while paused. Their published courses stay listed.</p>}
          <Field label={asking?.action === 'decline' ? 'Why (they see this)' : 'Note (optional, they see this)'} htmlFor="ed-note">
            <textarea id="ed-note" className="textarea" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
      <Modal open={!!fee} onClose={() => setFee(null)} title={`Fee for ${fee?.displayName ?? ''}`}
        actions={<><button className="btn btn-ghost" onClick={() => setFee(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={saveFee.isPending} onClick={() => saveFee.mutate()}>Save</button></>}>
        <Field label="Vela Muse fee (%)" htmlFor="ed-fee" hint="Leave empty to use the standard fee.">
          <input id="ed-fee" className="input" type="number" min={0} max={90} value={feeValue} onChange={(e) => setFeeValue(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------ categories

function Categories() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'admin-settings'], queryFn: () => api.get<{ platformFeePercent: number; categories: Category[] }>('/market/admin/settings') });
  const [adding, setAdding] = useState<{ parentId: number | null } | null>(null);
  const [renaming, setRenaming] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const done = () => { qc.invalidateQueries({ queryKey: MQK }); setAdding(null); setRenaming(null); setName(''); };
  const add = useMutation({
    mutationFn: () => api.post('/market/admin/categories', { name: name.trim(), parentId: adding?.parentId ?? null }),
    onSuccess: () => { toast('Added'); done(); },
    onError: (e) => toast(errorText(e), true),
  });
  const save = useMutation({
    mutationFn: (c: { id: number; name: string; active: boolean }) => api.put(`/market/admin/categories/${c.id}`, { name: c.name, active: c.active }),
    onSuccess: () => { toast('Saved'); done(); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <>
      <div className="row"><p className="small muted grow">Categories and sub-categories people filter by. Turning one off hides it from new courses; courses already in it keep it.</p>
        <button className="btn btn-primary btn-sm" onClick={() => setAdding({ parentId: null })}><Plus size={15} aria-hidden="true" /> Category</button></div>
      <Load q={q}>
        {(d) => (
          <Card>
            <div className="list">
              {d.categories.map((c) => (
                <div key={c.id}>
                  <CatRow c={c} onRename={() => { setRenaming(c); setName(c.name); }} onToggle={(v) => save.mutate({ id: c.id, name: c.name, active: v })}
                    extra={<button className="btn btn-text btn-sm" onClick={() => setAdding({ parentId: c.id })}>+ Sub-category</button>} />
                  {(c.subs ?? []).map((s) => (
                    <div key={s.id} className="mk-cat-sub">
                      <CatRow c={s} onRename={() => { setRenaming(s); setName(s.name); }} onToggle={(v) => save.mutate({ id: s.id, name: s.name, active: v })} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Card>
        )}
      </Load>
      <Modal open={!!adding || !!renaming} onClose={() => { setAdding(null); setRenaming(null); }}
        title={renaming ? 'Rename' : adding?.parentId ? 'New sub-category' : 'New category'}
        actions={<><button className="btn btn-ghost" onClick={() => { setAdding(null); setRenaming(null); }}>Cancel</button>
          <button className="btn btn-primary" disabled={!name.trim() || add.isPending || save.isPending}
            onClick={() => (renaming ? save.mutate({ id: renaming.id, name: name.trim(), active: renaming.active }) : add.mutate())}>Save</button></>}>
        <Field label="Name" htmlFor="cat-name"><input id="cat-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      </Modal>
    </>
  );
}

function CatRow({ c, onRename, onToggle, extra }: { c: Category; onRename: () => void; onToggle: (v: boolean) => void; extra?: React.ReactNode }) {
  return (
    <div className="list-row">
      <span className={`grow ${c.parentId ? 'small' : 'bold'}`} style={{ opacity: c.active ? 1 : 0.5 }}>{c.name}</span>
      {extra}
      <button className="btn btn-text btn-sm" onClick={onRename}>Rename</button>
      <Switch label={`${c.name} on`} checked={c.active} onChange={onToggle} />
    </div>
  );
}

// ------------------------------------------------------------------ sales

function Sales() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'admin-sales'], queryFn: () => api.get<{ totals: { sales: number; platform: number; educators: number }; sales: Sale[] }>('/market/admin/sales') });
  const [refunding, setRefunding] = useState<Sale | null>(null);
  const refund = useMutation({
    mutationFn: (id: number) => api.post(`/market/admin/sales/${id}/refund`),
    onSuccess: () => { toast('Refunded. The buyer and the educator have been told.'); setRefunding(null); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Load q={q}>
      {(d) => (
        <div className="stack">
          <div className="grid-3">
            <Stat label="Course sales" value={money(d.totals.sales)} />
            <Stat label="Vela Muse fees" value={money(d.totals.platform)} />
            <Stat label="Paid to educators" value={money(d.totals.educators)} />
          </div>
          {d.sales.length === 0 ? <p className="muted">No sales yet.</p> : (
            <div className="list">
              {d.sales.map((s) => (
                <div key={s.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                  <div className="grow" style={{ minWidth: 220 }}>
                    <Link to={`/app/marketplace/${s.courseId}`} className="bold small">{s.courseTitle}</Link>
                    <p className="tiny muted">{s.educatorName} · for {s.forLabel} · {longDate(s.paidAt ?? s.createdAt)}{s.note ? ` · ${s.note}` : ''}</p>
                  </div>
                  <span className="small">{s.amount ? money(s.amount) : ''}{s.platformFee ? <span className="tiny muted"> (fee {money(s.platformFee)})</span> : null}</span>
                  <Pill tone={statusTone(s.status)}>{s.statusLabel}</Pill>
                  {s.status === 'PAID' && <button className="btn btn-text btn-sm" onClick={() => setRefunding(s)}>Refund</button>}
                </div>
              ))}
            </div>
          )}
          <Confirm open={!!refunding} title="Refund this sale?"
            message={refunding ? `${money(refunding.amount)} goes back to ${refunding.buyerName}${refunding.educatorShare ? `, and the educator's share (${money(refunding.educatorShare)}) is taken back` : ''}. They lose the course. This can't be undone.` : ''}
            confirm="Refund" danger busy={refund.isPending} onConfirm={() => refunding && refund.mutate(refunding.id)} onClose={() => setRefunding(null)} />
        </div>
      )}
    </Load>
  );
}

// ------------------------------------------------------------------ give a course

function Give() {
  const toast = useToast();
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: [...MQK, 'admin-courses', 'PUBLISHED'], queryFn: () => api.get<CourseCard[]>('/market/admin/courses?status=PUBLISHED') });
  const salons = useSalons();
  const [courseId, setCourseId] = useState('');
  const [to, setTo] = useState<'person' | 'school'>('person');
  const [email, setEmail] = useState('');
  const [salonId, setSalonId] = useState('');
  const [note, setNote] = useState('');
  const give = useMutation({
    mutationFn: () => api.post<Sale>('/market/admin/give', { courseId: Number(courseId), email: to === 'person' ? email.trim() : null, salonId: to === 'school' ? Number(salonId) : null, note: note.trim() || null }),
    onSuccess: (s) => { toast(`Given to ${s.forLabel}`); setEmail(''); setNote(''); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  const ready = courseId && (to === 'person' ? email.trim() : salonId);
  return (
    <Section title="Give a course without payment">
      <Card>
        <div className="stack">
          <p className="small muted">For scholarships, partners or fixing a payment problem. It shows in Sales as “Given by Vela Muse”.</p>
          <Field label="Course" htmlFor="gv-course">
            <select id="gv-course" className="select" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">Pick a published course</option>
              {(courses.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title} ({c.accessLabel})</option>)}
            </select>
          </Field>
          <Chips label="Give to" value={to} onChange={setTo} options={[{ value: 'person', label: 'One person' }, { value: 'school', label: 'A whole school or salon' }]} />
          {to === 'person' ? (
            <Field label="Their email" htmlFor="gv-email"><input id="gv-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          ) : (
            <Field label="School or salon" htmlFor="gv-salon">
              <select id="gv-salon" className="select" value={salonId} onChange={(e) => setSalonId(e.target.value)}>
                <option value="">Pick one</option>
                {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Note (optional)" htmlFor="gv-note"><input id="gv-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Scholarship" /></Field>
          <div><button className="btn btn-primary" disabled={!ready || give.isPending} onClick={() => give.mutate()}>{give.isPending ? 'Giving…' : 'Give the course'}</button></div>
        </div>
      </Card>
    </Section>
  );
}

// ------------------------------------------------------------------ fee

function Fee() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'admin-settings'], queryFn: () => api.get<{ platformFeePercent: number }>('/market/admin/settings') });
  const [value, setValue] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api.put('/market/admin/settings', { platformFeePercent: Number(value) }),
    onSuccess: () => { toast('Saved. New sales use this fee.'); setValue(null); qc.invalidateQueries({ queryKey: MQK }); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Load q={q}>
      {(d) => (
        <Card>
          <div className="stack">
            <Field label="Vela Muse fee on educators' paid courses (%)" htmlFor="fee" hint="Taken from each sale; Stripe pays the rest to the educator. You can set a different fee for one educator under Educators.">
              <input id="fee" className="input" style={{ maxWidth: 160 }} type="number" min={0} max={90} value={value ?? String(d.platformFeePercent)} onChange={(e) => setValue(e.target.value)} />
            </Field>
            <Banner tone="info">Vela Muse's own paid courses keep the whole price.</Banner>
            <div><button className="btn btn-primary" disabled={value === null || value === '' || save.isPending} onClick={() => save.mutate()}>Save</button></div>
          </div>
        </Card>
      )}
    </Load>
  );
}
