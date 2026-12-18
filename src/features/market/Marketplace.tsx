/*
 * The lesson marketplace: every course in one place (Vela Muse's own and approved educators'), with
 * category › sub-category › level filters; education services from educators; the school's Academy courses
 * (assign to classes or students, see progress); Teach (apply, courses, services, payouts) and Admin.
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Store, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { longDate } from '@/lib/format';
import { Avatar, Banner, Card, Chips, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { useClasses } from '../staff/academyFiles';
import { plural, type Student } from '../staff/shared';
import {
  ACCESS, CourseGrid, EmptyIcon, MQK, ProgressBar, qs, statusTone, useMarketHome,
  type CourseCard, type Educator, type MarketHome, type Offer, type OfferRequest, type Sale,
} from './shared';
import { Teach } from './Teach';
import { MarketAdmin } from './Admin';

type Tab = 'browse' | 'mine' | 'services' | 'educators' | 'school' | 'teach' | 'admin';

export function Marketplace() {
  const home = useMarketHome();
  const [params, setParams] = useSearchParams();
  return (
    <div className="stack-lg">
      <PageHeader eyebrow="Vela Muse" title="Marketplace" sub="Courses, step by step, from Vela Muse and approved educators. Live classes and coaching too." />
      <Load q={home}>{(h) => <Body h={h} tab={(params.get('tab') as Tab) || 'browse'} setTab={(t) => setParams(t === 'browse' ? {} : { tab: t }, { replace: true })} />}</Load>
    </div>
  );
}

function Body({ h, tab, setTab }: { h: MarketHome; tab: Tab; setTab: (t: Tab) => void }) {
  const me = h.me;
  const options: { value: Tab; label: string }[] = [
    { value: 'browse', label: `Browse (${h.courseCount})` },
    { value: 'mine', label: `My courses${h.myCourses ? ` (${h.myCourses})` : ''}` },
    { value: 'services', label: 'Services' },
    { value: 'educators', label: 'Educators' },
  ];
  if (me.canTeach && me.salonName) options.push({ value: 'school', label: 'Our Academy' });
  if (!me.isStudent || me.isAdmin || me.educatorStatus) options.push({ value: 'teach', label: `Teach${h.newRequests ? ` (${h.newRequests} new)` : ''}` });
  if (me.isAdmin) options.push({ value: 'admin', label: `Admin${(h.toReview ?? 0) + (h.applications ?? 0) ? ` (${(h.toReview ?? 0) + (h.applications ?? 0)})` : ''}` });
  const current = options.some((o) => o.value === tab) ? tab : 'browse';
  return (
    <>
      <div className="mk-tabs"><Chips label="Marketplace sections" value={current} onChange={setTab} options={options} /></div>
      {current === 'browse' && <Browse h={h} />}
      {current === 'mine' && <MyCourses />}
      {current === 'services' && <Services />}
      {current === 'educators' && <Educators />}
      {current === 'school' && <School />}
      {current === 'teach' && <Teach h={h} />}
      {current === 'admin' && <MarketAdmin h={h} />}
    </>
  );
}

// ------------------------------------------------------------------ browse

function Browse({ h }: { h: MarketHome }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sub, setSub] = useState('');
  const [level, setLevel] = useState('');
  const [access, setAccess] = useState('');
  const query = qs({ q: q.trim(), categoryId: cat, subCategoryId: sub, level, access });
  const list = useQuery({ queryKey: [...MQK, 'courses', query], queryFn: () => api.get<CourseCard[]>(`/market/courses${query}`) });
  const subs = h.categories.find((c) => String(c.id) === cat)?.subs ?? [];
  const filtered = !!(q || cat || sub || level || access);
  return (
    <div className="stack">
      {h.me.planIncludes && <Banner tone="ok">Your plan includes Marketplace courses: every course marked “Included in a plan” is open to you.</Banner>}
      <div className="mk-filters">
        <label className="mk-search">
          <Search size={18} aria-hidden="true" />
          <input className="input" placeholder="Search courses, topics or educators" aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="select" aria-label="Category" value={cat} onChange={(e) => { setCat(e.target.value); setSub(''); }}>
          <option value="">All categories</option>
          {h.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="select" aria-label="Sub-category" value={sub} onChange={(e) => setSub(e.target.value)} disabled={!subs.length}>
          <option value="">{cat ? 'All sub-categories' : 'Pick a category first'}</option>
          {subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="select" aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {h.levels.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <select className="select" aria-label="Price" value={access} onChange={(e) => setAccess(e.target.value)}>
          <option value="">Free, plan and paid</option>
          {ACCESS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
      </div>
      {filtered && (
        <div className="row">
          <span className="small muted grow">{list.data ? plural(list.data.length, 'course') : ''}</span>
          <button className="btn btn-text btn-sm" onClick={() => { setQ(''); setCat(''); setSub(''); setLevel(''); setAccess(''); }}>Clear filters</button>
        </div>
      )}
      <Load q={list}>
        {(l) => (
          <CourseGrid list={l} empty={<Empty icon={<EmptyIcon />} title={filtered ? 'No courses match' : 'No courses yet'} message={filtered ? 'Try fewer filters.' : 'Courses appear here once they are published.'} />} />
        )}
      </Load>
    </div>
  );
}

// ------------------------------------------------------------------ my courses

function MyCourses() {
  const list = useQuery({ queryKey: [...MQK, 'mine'], queryFn: () => api.get<CourseCard[]>('/market/mine') });
  const bought = useQuery({ queryKey: [...MQK, 'purchases'], queryFn: () => api.get<Sale[]>('/market/purchases') });
  return (
    <div className="stack-lg">
      <Load q={list}>
        {(l) => (
          <CourseGrid
            list={l}
            empty={<Empty icon={<EmptyIcon />} title="No courses yet" message="Courses your school gives you, and courses you start, show here." />}
            extra={(c) => (
              <>
                {c.source === 'ASSIGNED' && <p className="tiny muted">From {c.assignedByName ?? 'your school'}{c.dueDate ? ` · due ${longDate(c.dueDate)}` : ''}</p>}
                {c.canOpen === false && <Pill tone="warn">No longer open</Pill>}
              </>
            )}
          />
        )}
      </Load>
      {(bought.data ?? []).length > 0 && (
        <Section title="Bought" count={bought.data!.length}>
          <div className="list">
            {bought.data!.map((s) => (
              <Link key={s.id} to={`/app/marketplace/${s.courseId}`} className="list-row clickable" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="grow" style={{ minWidth: 0 }}>
                  <p className="bold small ellipsis">{s.courseTitle}</p>
                  <p className="tiny muted">For {s.forLabel} · {longDate(s.paidAt ?? s.createdAt)}</p>
                </div>
                <span className="small">{s.amount ? `$${s.amount.toFixed(2)}` : ''}</span>
                <Pill tone={statusTone(s.status)}>{s.statusLabel}</Pill>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ services

function Services() {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const query = qs({ q: q.trim(), kind });
  const list = useQuery({ queryKey: [...MQK, 'services', query], queryFn: () => api.get<Offer[]>(`/market/services${query}`) });
  const mine = useQuery({ queryKey: [...MQK, 'my-requests'], queryFn: () => api.get<OfferRequest[]>('/market/requests/mine') });
  const [asking, setAsking] = useState<Offer | null>(null);
  return (
    <div className="stack-lg">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <label className="mk-search grow">
          <Search size={18} aria-hidden="true" />
          <input className="input" placeholder="Search live classes, coaching and workshops" aria-label="Search services" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="select" style={{ width: 'auto' }} aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Every kind</option>
          <option value="LIVE_CLASS">Live classes</option>
          <option value="COACHING">Coaching</option>
          <option value="WORKSHOP">Workshops</option>
          <option value="OTHER">Other</option>
        </select>
      </div>
      <Load q={list}>
        {(l) =>
          l.length === 0 ? (
            <Empty icon={<Users size={28} aria-hidden="true" />} title="No services yet" message="Educators list live classes, coaching and workshops here." />
          ) : (
            <div className="grid-2">
              {l.map((o) => (
                <Card key={o.id}>
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Pill tone="info">{o.kindLabel}</Pill>
                      {o.whereLabel && <Pill>{o.whereLabel}</Pill>}
                    </div>
                    <p className="bold">{o.title}</p>
                    {o.educator && <Link to={`/app/marketplace/educators/${o.educator.id}`} className="small">By {o.educator.displayName}</Link>}
                    {o.description && <p className="small muted mk-body">{o.description}</p>}
                    <p className="small"><span className="bold">{o.priceLabel}</span>{o.duration ? ` · ${o.duration}` : ''}</p>
                    <div><button className="btn btn-primary btn-sm" onClick={() => setAsking(o)}>Ask about this</button></div>
                  </div>
                </Card>
              ))}
            </div>
          )
        }
      </Load>
      {(mine.data ?? []).length > 0 && (
        <Section title="Your requests" count={mine.data!.length}>
          <div className="list">
            {mine.data!.map((r) => (
              <div key={r.id} className="list-row" style={{ alignItems: 'flex-start' }}>
                <div className="grow stack" style={{ gap: 4, minWidth: 0 }}>
                  <p className="bold small">{r.offerTitle} <span className="tiny muted">· {r.educatorName}</span></p>
                  <p className="small muted">You: {r.message}</p>
                  {r.reply ? <p className="small">Reply: {r.reply}</p> : <p className="tiny muted">Waiting for a reply</p>}
                </div>
                <Pill tone={statusTone(r.status)}>{r.status === 'NEW' ? 'Sent' : r.status === 'ANSWERED' ? 'Answered' : 'Closed'}</Pill>
              </div>
            ))}
          </div>
        </Section>
      )}
      {asking && <AskModal offer={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}

export function AskModal({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [when, setWhen] = useState('');
  const send = useMutation({
    mutationFn: () => api.post<{ message: string }>(`/market/services/${offer.id}/ask`, { message: message.trim(), contact: contact.trim() || null, preferredDate: when.trim() || null }),
    onSuccess: (r) => {
      toast(r.message ?? 'Sent');
      qc.invalidateQueries({ queryKey: [...MQK, 'my-requests'] });
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={`Ask about “${offer.title}”`}
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!message.trim() || send.isPending} onClick={() => send.mutate()}>{send.isPending ? 'Sending…' : 'Send'}</button></>}>
      <div className="stack">
        <p className="small muted">{offer.educator ? `${offer.educator.displayName} gets your message and replies here.` : 'The educator gets your message and replies here.'}</p>
        <Field label="Your message" htmlFor="ask-msg">
          <textarea id="ask-msg" className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How many people, what you'd like to learn, any questions" />
        </Field>
        <Field label="Preferred dates (optional)" htmlFor="ask-when">
          <input id="ask-when" className="input" value={when} onChange={(e) => setWhen(e.target.value)} placeholder="For example: weekends in March" />
        </Field>
        <Field label="Best way to reach you (optional)" htmlFor="ask-contact" hint="Your email is shared when you leave this empty.">
          <input id="ask-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ educators

function Educators() {
  const list = useQuery({ queryKey: [...MQK, 'educators'], queryFn: () => api.get<Educator[]>('/market/educators') });
  return (
    <Load q={list}>
      {(l) =>
        l.length === 0 ? (
          <Empty icon={<Store size={28} aria-hidden="true" />} title="No educators yet" message="Educators and brands appear here once Vela Muse approves them." />
        ) : (
          <div className="grid-2">
            {l.map((e) => (
              <Link key={e.id} to={`/app/marketplace/educators/${e.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="row-top" style={{ gap: 12 }}>
                  <Avatar name={e.displayName} size={44} />
                  <div className="grow stack" style={{ gap: 4, minWidth: 0 }}>
                    <p className="bold">{e.displayName}</p>
                    {e.headline && <p className="small muted">{e.headline}</p>}
                    {e.specialties && <p className="tiny muted">{e.specialties}</p>}
                    <p className="tiny">{plural(Number(e.courses ?? 0), 'course')} · {plural(Number(e.services ?? 0), 'service')}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )
      }
    </Load>
  );
}

// ------------------------------------------------------------------ the school's Academy

function School() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: [...MQK, 'school'], queryFn: () => api.get<CourseCard[]>('/market/school') });
  const [assigning, setAssigning] = useState<CourseCard | null>(null);
  const [watching, setWatching] = useState<CourseCard | null>(null);
  const [removing, setRemoving] = useState<CourseCard | null>(null);
  const remove = useMutation({
    mutationFn: (id: number) => api.del<{ message: string }>(`/market/courses/${id}/school`),
    onSuccess: (r) => { toast(r.message); qc.invalidateQueries({ queryKey: MQK }); setRemoving(null); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div className="stack">
      <p className="small muted">Courses your school uses. Add more from Browse (free courses, courses in your plan, and courses you bought for the school), then assign them to classes or students.</p>
      <Load q={list}>
        {(l) =>
          l.length === 0 ? (
            <Empty icon={<EmptyIcon />} title="No courses in your Academy yet" message="Open a course in Browse and choose “Add to our Academy”." />
          ) : (
            <div className="list">
              {l.map((c) => (
                <div key={c.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                  <div className="grow" style={{ minWidth: 200 }}>
                    <Link to={`/app/marketplace/${c.id}`} className="bold small">{c.title}</Link>
                    <p className="tiny muted">{[c.category, c.levelLabel, c.accessLabel].filter(Boolean).join(' · ')} · by {c.educatorName}</p>
                    <p className="tiny">{plural(c.assigned ?? 0, 'student')} assigned · {c.finished ?? 0} finished</p>
                  </div>
                  <button className="btn btn-primary btn-sm" onClick={() => setAssigning(c)}>Assign</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setWatching(c)}>Progress</button>
                  <button className="btn btn-text btn-sm" onClick={() => setRemoving(c)}>Remove</button>
                </div>
              ))}
            </div>
          )
        }
      </Load>
      {assigning && <AssignCourse course={assigning} onClose={() => setAssigning(null)} />}
      {watching && <ProgressModal course={watching} onClose={() => setWatching(null)} />}
      <Confirm open={!!removing} title="Remove from your Academy?" message="Students who already have it keep it. You can add it again any time."
        confirm="Remove" busy={remove.isPending} onConfirm={() => removing && remove.mutate(removing.id)} onClose={() => setRemoving(null)} />
    </div>
  );
}

export function AssignCourse({ course, onClose }: { course: { id: number; title: string }; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const students = useQuery({ queryKey: ['staff', 'students'], queryFn: () => api.get<Student[]>('/academy/students') });
  const classes = useClasses();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [pickedClasses, setPickedClasses] = useState<Set<number>>(new Set());
  const [due, setDue] = useState('');
  const [find, setFind] = useState('');
  const needle = find.trim().toLowerCase();
  const shown = (students.data ?? []).filter((s) => !needle || s.fullName.toLowerCase().includes(needle) || (s.email ?? '').toLowerCase().includes(needle));
  const toggle = (set: Set<number>, id: number, on: boolean) => {
    const x = new Set(set);
    if (on) x.add(id);
    else x.delete(id);
    return x;
  };
  const reach = new Set(picked);
  (classes.data ?? []).filter((c) => pickedClasses.has(c.id)).forEach((c) => c.studentIds.forEach((id) => reach.add(id)));
  const nothing = picked.size === 0 && pickedClasses.size === 0;
  const save = useMutation({
    mutationFn: () => api.post<{ added: number; message?: string }>(`/market/courses/${course.id}/assign`, { studentIds: [...picked], classIds: [...pickedClasses], dueDate: due || null }),
    onSuccess: (r) => {
      toast(r.added ? `Assigned to ${plural(r.added, 'student')}` : 'They already have it');
      qc.invalidateQueries({ queryKey: MQK });
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title={`Assign “${course.title}”`}
      actions={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={nothing || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Assigning…' : nothing ? 'Pick a class or students' : `Assign to ${plural(reach.size, 'student')}`}
        </button></>}>
      <div className="stack">
        {(classes.data ?? []).length > 0 && (
          <>
            <p className="eyebrow">Classes</p>
            <div className="staff-picklist">
              {classes.data!.map((c) => (
                <label key={c.id} className="check">
                  <input type="checkbox" checked={pickedClasses.has(c.id)} onChange={(e) => setPickedClasses((s) => toggle(s, c.id, e.target.checked))} />
                  <Users size={20} aria-hidden="true" />
                  <span className="grow"><span className="bold small" style={{ display: 'block' }}>{c.name}</span><span className="tiny muted">{plural(c.studentIds.length, 'student')}</span></span>
                </label>
              ))}
            </div>
          </>
        )}
        <p className="eyebrow">Students{picked.size > 0 ? ` (${picked.size} picked)` : ''}</p>
        {(students.data ?? []).length > 8 && (
          <input className="input" type="search" aria-label="Find a student" placeholder="Find a student by name or email" value={find} onChange={(e) => setFind(e.target.value)} />
        )}
        {students.isLoading ? <Spinner /> : (students.data ?? []).length === 0 ? <p className="muted">No students yet.</p> : shown.length === 0 ? <p className="muted">No student matches “{find.trim()}”.</p> : (
          <div className="staff-picklist">
            {shown.map((s) => (
              <label key={s.userId} className="check">
                <input type="checkbox" checked={picked.has(s.userId)} onChange={(e) => setPicked((x) => toggle(x, s.userId, e.target.checked))} />
                <Avatar name={s.fullName} size={30} />
                <span className="grow"><span className="bold small" style={{ display: 'block' }}>{s.fullName}</span>{s.email && <span className="tiny muted">{s.email}</span>}</span>
              </label>
            ))}
          </div>
        )}
        <Field label="Due date (optional)" htmlFor="mk-due">
          <input id="mk-due" type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

interface ProgressData extends CourseCard {
  people: { userId: number; name: string; isStudent: boolean; source: string; done: number; total: number; completedAt: string | null; dueDate: string | null; overdue: boolean; assignedByName: string | null }[];
}

export function ProgressModal({ course, onClose }: { course: { id: number; title: string }; onClose: () => void }) {
  const q = useQuery({ queryKey: [...MQK, 'progress', course.id], queryFn: () => api.get<ProgressData>(`/market/courses/${course.id}/progress`) });
  return (
    <Modal open onClose={onClose} title={`Progress: ${course.title}`} wide actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      <Load q={q}>
        {(d) =>
          d.people.length === 0 ? <p className="muted">Nobody at your school has started it yet.</p> : (
            <div className="list">
              {d.people.map((r) => (
                <div key={r.userId} className="list-row">
                  <Avatar name={r.name} size={32} />
                  <div className="grow stack" style={{ gap: 4, minWidth: 0 }}>
                    <p className="bold small">{r.name}</p>
                    <ProgressBar done={r.done} total={r.total} />
                    <p className="tiny muted">
                      {r.completedAt ? `Finished ${longDate(r.completedAt)}` : `${r.done} of ${r.total} steps`}
                      {r.dueDate ? ` · due ${longDate(r.dueDate)}` : ''}
                    </p>
                  </div>
                  {r.completedAt ? <Pill tone="ok">Finished</Pill> : r.overdue ? <Pill tone="danger">Overdue</Pill> : r.done > 0 ? <Pill tone="info">Started</Pill> : <Pill>Not started</Pill>}
                </div>
              ))}
            </div>
          )
        }
      </Load>
    </Modal>
  );
}
