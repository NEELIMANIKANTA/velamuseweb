// A course's page (what it covers, its numbered steps, how to get it, the school's Academy) and its step viewer;
// an educator's public profile.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink, FileText, Lock, PlayCircle, Type } from 'lucide-react';
import { api, errorText, serverUrl } from '@/lib/api';
import { longDate } from '@/lib/format';
import { Avatar, Banner, Card, Load, Modal, Pill, Section, Switch, useToast } from '@/components/ui';
import { FileList } from '../staff/academyFiles';
import type { VideoAsset } from '../staff/shared';
import { AskModal, AssignCourse, ProgressModal } from './Marketplace';
import {
  Cover, CourseGrid, MQK, ProgressBar, accessTone, minutesLabel, statusTone,
  type CourseCard, type CourseDetail, type Educator, type Offer, type StepFull, type StepRow,
} from './shared';

export function CoursePage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: [...MQK, 'course', id], queryFn: () => api.get<CourseDetail>(`/market/courses/${id}`) });
  return (
    <div className="stack-lg">
      <Link to="/app/marketplace" className="btn btn-text btn-sm" style={{ alignSelf: 'flex-start', justifySelf: 'start' }}><ArrowLeft size={16} aria-hidden="true" /> Marketplace</Link>
      <Load q={q}>{(c) => <CourseBody c={c} />}</Load>
    </div>
  );
}

function CourseBody({ c }: { c: CourseDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<StepRow | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [watching, setWatching] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: MQK });

  useEffect(() => {
    if (params.get('checkout') === 'canceled') {
      toast('Checkout canceled. Nothing was charged.');
      setParams({}, { replace: true });
    }
  }, [params, setParams, toast]);

  const start = useMutation({
    mutationFn: () => api.post<CourseDetail>(`/market/courses/${c.id}/start`),
    onSuccess: (d) => {
      refresh();
      const next = d.stepList.find((s) => !s.done) ?? d.stepList[0];
      if (next) setOpen(next);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const buy = useMutation({
    mutationFn: (forSchool: boolean) => api.post<{ url: string }>(`/market/courses/${c.id}/buy`, { forSchool }),
    onSuccess: (r) => window.location.assign(r.url),
    onError: (e) => toast(errorText(e), true),
  });
  const add = useMutation({
    mutationFn: () => api.post<{ message: string }>(`/market/courses/${c.id}/school`),
    onSuccess: (r) => { toast(r.message); refresh(); },
    onError: (e) => toast(errorText(e), true),
  });

  const done = c.stepList.filter((s) => s.done).length;
  const nextStep = c.stepList.find((s) => !s.done) ?? c.stepList[0];
  return (
    <>
      <div className="mk-hero">
        <Cover url={c.coverUrl} title={c.title} />
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <Pill tone={accessTone(c.access)}>{c.accessLabel}</Pill>
            {c.levelLabel && <Pill>{c.levelLabel}</Pill>}
            {c.status !== 'PUBLISHED' && <Pill tone={statusTone(c.status)}>{c.statusLabel}</Pill>}
          </div>
          <h1 style={{ fontSize: 28, margin: 0 }}>{c.title}</h1>
          {(c.category || c.subCategory) && <p className="small muted">{[c.category, c.subCategory].filter(Boolean).join(' › ')}</p>}
          <p className="small">
            By {c.educatorId ? <Link to={`/app/marketplace/educators/${c.educatorId}`}>{c.educatorName}</Link> : c.educatorName}
            {' · '}{c.steps} {c.steps === 1 ? 'step' : 'steps'}{c.minutes ? ` · ${minutesLabel(c.minutes)} of video` : ''}
          </p>
          {c.summary && <p>{c.summary}</p>}
          {c.enrolled && (
            <div className="stack" style={{ gap: 4, maxWidth: 360 }}>
              <ProgressBar done={done} total={c.stepList.length} />
              <span className="tiny muted">{c.progress?.completed ? 'Finished. Well done!' : `${done} of ${c.stepList.length} steps done`}
                {c.assignedByName ? ` · from ${c.assignedByName}` : ''}{c.dueDate ? ` · due ${longDate(c.dueDate)}` : ''}</span>
            </div>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {c.canOpen ? (
              c.enrolled ? (
                nextStep && <button className="btn btn-primary" onClick={() => setOpen(nextStep)}>{c.progress?.completed ? 'Go over the steps' : done ? 'Continue' : 'Start step 1'}</button>
              ) : (
                <button className="btn btn-primary" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? 'Starting…' : 'Start the course'}</button>
              )
            ) : c.get.canBuy ? (
              <button className="btn btn-primary" disabled={buy.isPending} onClick={() => buy.mutate(false)}>{buy.isPending ? 'Opening checkout…' : `Buy for ${c.accessLabel}`}</button>
            ) : null}
            {c.get.canBuyForSchool && (
              <button className="btn btn-ghost" disabled={buy.isPending} onClick={() => buy.mutate(true)}>Buy for everyone at {c.school?.name ?? 'your school'}</button>
            )}
            {c.isOwner && <button className="btn btn-ghost" onClick={() => navigate(`/app/marketplace/teach/${c.id}`)}>Edit course</button>}
          </div>
          {!c.canOpen && c.access === 'PLAN' && (
            <Banner tone="info">This course is included in plans with Marketplace courses. <Link to="/app/plan">See plans</Link></Banner>
          )}
          {c.get.boughtForSchool && <p className="tiny muted">Your school has bought this course for everyone.</p>}
          {c.school && c.school.canTeach && (
            <Card>
              <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <div className="grow">
                  <p className="bold small">{c.school.name}’s Academy</p>
                  <p className="tiny muted">{c.school.inAcademy ? 'In your Academy. Assign it to classes or students.' : c.school.canAdd ? 'Add it to assign it to classes or students.'
                    : c.access === 'PAID' ? 'Buy it for the school first to add it to your Academy.' : "Your school's plan doesn't include Marketplace courses."}</p>
                </div>
                {c.school.inAcademy ? (
                  <>
                    <button className="btn btn-primary btn-sm" onClick={() => setAssigning(true)}>Assign</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setWatching(true)}>Progress</button>
                  </>
                ) : c.school.canAdd && (
                  <button className="btn btn-primary btn-sm" disabled={add.isPending} onClick={() => add.mutate()}>Add to our Academy</button>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {c.description && <Section title="About this course"><p className="mk-body">{c.description}</p></Section>}

      <Section title="Steps" count={c.stepList.length}>
        <Card>
          {c.stepList.length === 0 ? <p className="muted">No steps yet.</p> : c.stepList.map((s) => (
            <div key={s.id} className="mk-step">
              <span className={`mk-step-num${s.done ? ' done' : ''}`}>{s.done ? <Check size={15} aria-label="Done" /> : s.position}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                {s.canOpen ? (
                  <button className="link bold small" onClick={() => setOpen(s)}>{s.title}</button>
                ) : (
                  <span className="bold small">{s.title}</span>
                )}
                <p className="tiny muted row" style={{ gap: 8 }}>
                  {s.hasVideo && <span className="row" style={{ gap: 3 }}><PlayCircle size={13} aria-hidden="true" /> {s.minutes ? minutesLabel(s.minutes) : 'Video'}</span>}
                  {s.files > 0 && <span className="row" style={{ gap: 3 }}><FileText size={13} aria-hidden="true" /> {s.files} {s.files === 1 ? 'file' : 'files'}</span>}
                  {s.hasText && <span className="row" style={{ gap: 3 }}><Type size={13} aria-hidden="true" /> Notes</span>}
                </p>
              </div>
              {s.preview && !c.canOpen && <Pill tone="ok">Free preview</Pill>}
              {!s.canOpen && <Lock size={16} aria-label="Locked" />}
            </div>
          ))}
        </Card>
      </Section>

      {c.educator && (
        <Section title="About the educator">
          <Link to={`/app/marketplace/educators/${c.educator.id}`} className="card row" style={{ gap: 12, textDecoration: 'none', color: 'inherit' }}>
            <Avatar name={c.educator.displayName} size={44} />
            <div className="grow">
              <p className="bold">{c.educator.displayName}</p>
              {c.educator.headline && <p className="small muted">{c.educator.headline}</p>}
            </div>
          </Link>
        </Section>
      )}

      {open && (
        <StepViewer course={c} step={open} onChange={setOpen} onClose={() => { setOpen(null); refresh(); }} />
      )}
      {assigning && <AssignCourse course={c} onClose={() => setAssigning(false)} />}
      {watching && <ProgressModal course={c} onClose={() => setWatching(false)} />}
    </>
  );
}

function StepViewer({ course, step, onChange, onClose }: { course: CourseDetail; step: StepRow; onChange: (s: StepRow) => void; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...MQK, 'step', course.id, step.id], queryFn: () => api.get<StepFull>(`/market/courses/${course.id}/steps/${step.id}`) });
  // Done per step, so a save that finishes after moving on never ticks the wrong step.
  const [doneMap, setDoneMap] = useState<Record<number, boolean>>({});
  const done = doneMap[step.id] ?? step.done;
  const mark = useMutation({
    mutationFn: ({ id, v }: { id: number; v: boolean }) => api.post<{ message: string; completed: boolean }>(`/market/courses/${course.id}/steps/${id}/done`, { done: v }),
    onMutate: ({ id, v }) => setDoneMap((m) => ({ ...m, [id]: v })),
    onSuccess: (r, { v }) => {
      if (r.completed || v) toast(r.message);
      qc.invalidateQueries({ queryKey: [...MQK, 'course'] });
    },
    onError: (e, { id, v }) => {
      setDoneMap((m) => ({ ...m, [id]: !v }));
      toast(errorText(e), true);
    },
  });
  const openable = course.stepList.filter((s) => s.canOpen);
  const i = openable.findIndex((s) => s.id === step.id);
  const prev = i > 0 ? openable[i - 1] : null;
  const next = i >= 0 && i < openable.length - 1 ? openable[i + 1] : null;
  return (
    <Modal open onClose={onClose} wide title={`Step ${step.position}: ${step.title}`}
      actions={
        <>
          <button className="btn btn-ghost" disabled={!prev} onClick={() => prev && onChange(prev)}><ChevronLeft size={16} aria-hidden="true" /> Back</button>
          <span className="grow" />
          {course.canOpen && (
            <span className="row" style={{ gap: 8 }}>
              <span className="small bold">Done</span>
              <Switch label="Step done" checked={done} disabled={mark.isPending} onChange={(v) => mark.mutate({ id: step.id, v })} />
            </span>
          )}
          <button className="btn btn-primary" disabled={!next} onClick={() => { if (course.canOpen && !done) mark.mutate({ id: step.id, v: true }); if (next) onChange(next); }}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </>
      }>
      <Load q={q}>
        {(s) => (
          <div className="stack">
            {s.video && <StepVideo key={s.video.id} id={s.video.id} />}
            {s.body && <p className="mk-body">{s.body}</p>}
            {s.files.length > 0 && <FileList files={s.files.map((f) => ({ ...f, kind: 'COURSE_FILE' }) as VideoAsset)} />}
            {!s.video && !s.body && s.files.length === 0 && <p className="muted">This step has no content yet.</p>}
            {s.preview && !course.canOpen && <Banner tone="info">This is a free preview. Get the course to open every step.</Banner>}
          </div>
        )}
      </Load>
    </Modal>
  );
}

function StepVideo({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['academy', 'link', id], queryFn: () => api.get<{ url: string }>(`/academy/videos/${id}/link`), staleTime: 30 * 60_000 });
  return (
    <div className="mk-player">
      {q.data ? <video src={serverUrl(q.data.url)} controls playsInline /> : <p className="staff-player-msg" style={{ color: '#fff', padding: 24 }}>{q.error ? `This video could not be played. ${errorText(q.error)}` : 'Loading video…'}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ an educator's page

export function EducatorPage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: [...MQK, 'educator', id], queryFn: () => api.get<Educator & { courses: CourseCard[]; services: Offer[] }>(`/market/educators/${id}`) });
  const [asking, setAsking] = useState<Offer | null>(null);
  return (
    <div className="stack-lg">
      <Link to="/app/marketplace?tab=educators" className="btn btn-text btn-sm" style={{ alignSelf: 'flex-start', justifySelf: 'start' }}><ArrowLeft size={16} aria-hidden="true" /> Educators</Link>
      <Load q={q}>
        {(e) => (
          <>
            <div className="row-top" style={{ gap: 16 }}>
              <Avatar name={e.displayName} size={64} />
              <div className="grow stack" style={{ gap: 6 }}>
                <h1 style={{ fontSize: 26, margin: 0 }}>{e.displayName}</h1>
                {e.headline && <p className="muted">{e.headline}</p>}
                {e.specialties && <p className="small">Specialties: {e.specialties}</p>}
                {e.website && <a href={e.website} target="_blank" rel="noopener noreferrer" className="small row" style={{ gap: 4 }}>Website <ExternalLink size={13} aria-hidden="true" /></a>}
              </div>
            </div>
            {e.bio && <Section title="About"><p className="mk-body">{e.bio}</p></Section>}
            <Section title="Courses" count={e.courses.length}>
              <CourseGrid list={e.courses} empty={<p className="muted">No published courses yet.</p>} />
            </Section>
            <Section title="Live classes, coaching and workshops" count={e.services.length}>
              {e.services.length === 0 ? <p className="muted">No services listed.</p> : (
                <div className="grid-2">
                  {e.services.map((o) => (
                    <Card key={o.id}>
                      <div className="stack" style={{ gap: 6 }}>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><Pill tone="info">{o.kindLabel}</Pill>{o.whereLabel && <Pill>{o.whereLabel}</Pill>}</div>
                        <p className="bold">{o.title}</p>
                        {o.description && <p className="small muted mk-body">{o.description}</p>}
                        <p className="small"><span className="bold">{o.priceLabel}</span>{o.duration ? ` · ${o.duration}` : ''}</p>
                        <div><button className="btn btn-primary btn-sm" onClick={() => setAsking({ ...o, educator: e })}>Ask about this</button></div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Section>
          </>
        )}
      </Load>
      {asking && <AskModal offer={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}

