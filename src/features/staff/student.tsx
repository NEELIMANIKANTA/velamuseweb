// Student: My lessons (progress, watch, lesson files) and Practice (send a video or photos for grading, read feedback).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Camera, Film, Image as ImageIcon, MonitorPlay, PlayCircle, Video, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { shortDate, today, ymd, addDays } from '@/lib/format';
import { PlanBanner } from '@/features/billing/shared';
import { Card, Chips, Empty, Field, Load, Modal, PageHeader, Pill, Section, useToast } from '@/components/ui';
import {
  durationLabel, monthDay, sizeLabel, uploadVideo, UploadProgress, useVideoPicker, VideoPlayer, VideoTile,
  type Assignment, type PlayRequest, type Practice,
} from './shared';
import { FileList, MAX_PRACTICE_PHOTOS, PhotoGrid, uploadAcademyFile, useActivities, useFilesPicker } from './academyFiles';

function fromLine(a: Assignment): string {
  return [a.assignedByName ? `From ${a.assignedByName}` : null, a.dueDate ? `due ${monthDay(a.dueDate)}` : null].filter(Boolean).join(' · ');
}

type Filter = 'todo' | 'done' | 'all';

export function StudentLessons() {
  const qc = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('todo');
  const [play, setPlay] = useState<PlayRequest | null>(null);
  const q = useQuery({ queryKey: ['staff', 'my-assignments'], queryFn: () => api.get<Assignment[]>('/academy/my/assignments') });

  const open = (a: Assignment) => {
    const v = a.lesson?.video;
    if (!v?.streamPath) {
      toast(a.lesson?.files?.length ? 'This lesson is files only. Open them below the title.' : 'This lesson has no video yet', true);
      return;
    }
    setPlay({
      title: a.lesson?.title ?? 'Lesson',
      subtitle: fromLine(a),
      description: a.lesson?.description,
      streamPath: v.streamPath,
      assignmentId: a.id,
      resumeSeconds: a.watchedSeconds ?? 0,
      alreadyCompleted: !!a.completed,
    });
  };

  // A lesson with files only counts as done once the student opens one of its files.
  const markOpened = (a: Assignment) => {
    api.post(`/academy/my/assignments/${a.id}/progress`, { watchedSeconds: 0, completed: true })
      .then(() => qc.invalidateQueries({ queryKey: ['staff', 'my-assignments'] }))
      .catch(() => { /* a convenience only */ });
  };

  return (
    <>
      <PageHeader eyebrow="Vela Academy" title="My lessons" />
      <PlanBanner />
      <Load q={q}>
        {(items) => {
          const done = items.filter((a) => a.completed).length;
          const toWatch = items.filter((a) => !a.completed);
          const shown = filter === 'todo' ? toWatch : filter === 'done' ? items.filter((a) => a.completed) : items;
          const yesterday = ymd(addDays(today(), -1));
          const practiceDue = items
            .filter((a) => a.requirePractice && a.dueDate && a.dueDate >= yesterday)
            .map((a) => a.dueDate!)
            .sort();
          return (
            <div className="stack-lg">
              <div className="hero">
                <p className="eyebrow">Your progress</p>
                <h2 style={{ fontSize: 26, marginTop: 6 }}>{items.length === 0 ? 'No lessons yet' : `${done} of ${items.length} done`}</h2>
                <div className="progress" style={{ marginTop: 12 }} role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} aria-label="Lessons done">
                  <span style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
                </div>
                <p className="muted small" style={{ marginTop: 12 }}>
                  {practiceDue.length ? `Next practice due ${shortDate(practiceDue[0])}` : 'Your educators assign lessons here.'}
                </p>
                {practiceDue.length > 0 && (
                  <Link to="/app/practice" className="btn btn-gold btn-sm" style={{ marginTop: 14 }}>
                    <Video size={16} /> Upload practice
                  </Link>
                )}
              </div>
              <Chips<Filter>
                label="Show"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'todo', label: `To watch (${toWatch.length})` },
                  { value: 'done', label: 'Watched' },
                  { value: 'all', label: 'All' },
                ]}
              />
              {shown.length === 0 ? (
                <Empty
                  icon={<MonitorPlay size={40} />}
                  title={filter === 'todo' ? 'All caught up' : 'Nothing here yet'}
                  message={filter === 'todo' ? 'New lessons from your educators will appear here.' : 'Lessons you finish are listed here.'}
                />
              ) : (
                <div className="grid-2" style={{ alignItems: 'start' }}>
                  {shown.map((a) => {
                    const isNew = !a.completed && (a.watchedSeconds ?? 0) === 0;
                    const filesOnly = !a.lesson?.video && !!a.lesson?.files?.length;
                    return (
                      <div key={a.id}>
                        <VideoTile
                          title={a.lesson?.title ?? 'Lesson'}
                          filesOnly={filesOnly}
                          subtitle={fromLine(a)}
                          duration={durationLabel(a.lesson?.video?.durationSeconds)}
                          badge={isNew ? 'New' : null}
                          onPlay={filesOnly ? undefined : () => open(a)}
                          trailing={a.completed ? <Pill tone="ok">{filesOnly ? 'Opened' : 'Watched'}</Pill> : a.requirePractice ? <Pill>Practice</Pill> : undefined}
                        />
                        {filesOnly && a.lesson?.description && <p className="small" style={{ marginTop: 6 }}>{a.lesson.description}</p>}
                        <FileList files={a.lesson?.files} onOpened={filesOnly && !a.completed ? () => markOpened(a) : undefined} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }}
      </Load>
      <VideoPlayer
        play={play}
        onClose={() => {
          setPlay(null);
          // Progress is saved as the player closes; read it back shortly after.
          setTimeout(() => qc.invalidateQueries({ queryKey: ['staff', 'my-assignments'] }), 600);
        }}
      />
    </>
  );
}

// ------------------------------------------------------------------ practice

export function StudentPractice() {
  const qc = useQueryClient();
  const toast = useToast();
  const [naming, setNaming] = useState<{ assignment: Assignment | null } | null>(null);
  const [upload, setUpload] = useState<{ stage: string; progress: number } | null>(null);
  const [play, setPlay] = useState<PlayRequest | null>(null);
  const assignments = useQuery({ queryKey: ['staff', 'my-assignments'], queryFn: () => api.get<Assignment[]>('/academy/my/assignments') });
  const practice = useQuery({ queryKey: ['staff', 'my-practice'], queryFn: () => api.get<Practice[]>('/academy/my/practice') });

  async function send(assignment: Assignment | null, title: string, activity: string, media: { video: File } | { photos: File[] }) {
    setNaming(null);
    setUpload({ stage: 'Uploading…', progress: 0 });
    try {
      let body: Record<string, unknown>;
      let what: string;
      if ('video' in media) {
        const video = await uploadVideo(media.video, 'PRACTICE', (p) => setUpload({ stage: 'Uploading…', progress: p }));
        body = { videoId: video.id };
        what = sizeLabel(video.sizeBytes);
      } else {
        const ids: string[] = [];
        for (let i = 0; i < media.photos.length; i++) {
          setUpload({ stage: `Uploading photo ${i + 1} of ${media.photos.length}…`, progress: i / media.photos.length });
          ids.push((await uploadAcademyFile(media.photos[i], 'PHOTO')).id);
        }
        body = { photoIds: ids };
        what = `${media.photos.length} photo${media.photos.length === 1 ? '' : 's'}`;
      }
      setUpload({ stage: 'Sending for grading…', progress: 1 });
      await api.post('/academy/my/practice', { assignmentId: assignment?.id ?? null, title, activity: activity || null, ...body });
      toast(`Sent for grading (${what})`);
      await qc.invalidateQueries({ queryKey: ['staff', 'my-practice'] });
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUpload(null);
    }
  }

  const watch = (s: Practice) => {
    if (!s.video?.streamPath) return;
    setPlay({
      title: s.title ?? 'Practice',
      streamPath: s.video.streamPath,
      subtitle: s.status === 'GRADED' ? `Grade ${s.grade} / 5 · ${s.gradedByName ?? ''}` : 'Waiting for review',
      description: s.feedback,
    });
  };

  const loading = { isLoading: assignments.isLoading || practice.isLoading, error: assignments.error ?? practice.error, data: assignments.data && practice.data ? { a: assignments.data, p: practice.data } : undefined, refetch: () => { assignments.refetch(); practice.refetch(); } };

  return (
    <>
      <PageHeader eyebrow="Vela Academy" title="Practice" />
      {upload && (
        <div style={{ marginBottom: 16 }}>
          <UploadProgress stage={upload.stage} progress={upload.progress} note="Videos up to 100 MB, photos up to 15 MB. Keep this page open until it finishes." />
        </div>
      )}
      <Load q={loading}>
        {({ a, p }) => {
          // Practice still to send: assignments asking for a video with no submission yet.
          const sentFor = new Set(p.map((s) => s.assignmentId).filter((x): x is number => x != null));
          const open = a.filter((x) => x.requirePractice && !sentFor.has(x.id));
          const graded = p.filter((s) => s.status === 'GRADED');
          const waiting = p.filter((s) => s.status !== 'GRADED');
          return (
            <div className="stack-lg">
              {open.length === 0 ? (
                <Card>
                  <h3 style={{ fontSize: 20 }}>Send practice</h3>
                  <p className="small muted" style={{ margin: '6px 0 14px' }}>No practice is due right now. You can still send one for feedback.</p>
                  <button className="btn btn-primary" disabled={!!upload} onClick={() => setNaming({ assignment: null })}><Video size={18} /> Send practice</button>
                </Card>
              ) : (
                <div className="grid-2" style={{ alignItems: 'start' }}>
                  {open.map((x) => (
                    <Card key={x.id}>
                      <h3 style={{ fontSize: 21 }}>{x.lesson?.title ?? 'Practice'}</h3>
                      <p className="small muted" style={{ margin: '4px 0 14px' }}>
                        {[`For: ${x.lesson?.title ?? 'lesson'}`, x.dueDate ? `due ${monthDay(x.dueDate)}` : null].filter(Boolean).join(' · ')}
                      </p>
                      <button className="btn btn-primary" disabled={!!upload} onClick={() => setNaming({ assignment: x })}><Video size={18} /> Send practice</button>
                    </Card>
                  ))}
                </div>
              )}

              {graded.length > 0 && (
                <Section title="Feedback">
                  <div className="grid-2" style={{ alignItems: 'start' }}>
                    {graded.map((s) => (
                      <Card key={s.id} onClick={s.video?.streamPath ? () => watch(s) : undefined}>
                        <div className="row between wrap">
                          <p className="bold">{s.title ?? 'Practice'}</p>
                          <Pill tone="ok">Grade {s.grade} / 5</Pill>
                        </div>
                        {s.activity && s.activity !== s.title && <p className="tiny muted">{s.activity}</p>}
                        {s.feedback && <p style={{ marginTop: 10, lineHeight: 1.5 }}>“{s.feedback}”</p>}
                        <PhotoGrid photos={s.photos} label={s.title ?? 'Practice'} />
                        <p className="tiny muted" style={{ marginTop: 8 }}>{[s.gradedByName, monthDay(s.gradedAt)].filter(Boolean).join(' · ')}</p>
                      </Card>
                    ))}
                  </div>
                </Section>
              )}

              {waiting.length > 0 && (
                <Section title="In review">
                  <Card>
                    <div className="list">
                      {waiting.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="list-row"
                          onClick={() => (s.video ? watch(s) : undefined)}
                          style={{ width: '100%', background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                        >
                          {s.video ? <PlayCircle size={22} color="var(--bronze)" aria-hidden="true" /> : <ImageIcon size={22} color="var(--bronze)" aria-hidden="true" />}
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className="bold small" style={{ display: 'block' }}>{s.title ?? 'Practice'}</span>
                            <span className="tiny muted">{[s.submittedAt ? `Sent ${monthDay(s.submittedAt)}` : '', s.photos?.length ? `${s.photos.length} photo${s.photos.length === 1 ? '' : 's'}` : durationLabel(s.video?.durationSeconds)].filter(Boolean).join(' · ')}</span>
                          </span>
                          <Pill tone="warn">In review</Pill>
                        </button>
                      ))}
                    </div>
                  </Card>
                </Section>
              )}
            </div>
          );
        }}
      </Load>
      {naming && (
        <NamePracticeModal
          lessonTitle={naming.assignment?.lesson?.title ?? null}
          onClose={() => setNaming(null)}
          onSend={(title, activity, media) => send(naming.assignment, title, activity, media)}
        />
      )}
      <VideoPlayer play={play} onClose={() => setPlay(null)} />
    </>
  );
}

function NamePracticeModal({ lessonTitle, onClose, onSend }: {
  lessonTitle: string | null;
  onClose: () => void;
  onSend: (title: string, activity: string, media: { video: File } | { photos: File[] }) => void;
}) {
  const toast = useToast();
  const acts = useActivities();
  const [title, setTitle] = useState(lessonTitle ? `${lessonTitle} practice` : '');
  const [activity, setActivity] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const label = () => title.trim() || activity;
  const picker = useVideoPicker((f) => onSend(label(), activity, { video: f }));
  const photoPicker = useFilesPicker('image/*', (fs) =>
    setPhotos((cur) => {
      const all = [...cur, ...fs.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name))];
      if (all.length > MAX_PRACTICE_PHOTOS) toast(`Send at most ${MAX_PRACTICE_PHOTOS} photos`, true);
      return all.slice(0, MAX_PRACTICE_PHOTOS);
    }), true);
  const ready = () => {
    if (!label()) {
      toast('Pick what you practised or name it first', true);
      return false;
    }
    return true;
  };
  return (
    <Modal open onClose={onClose} title="Send practice" actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        {photos.length > 0 && <button className="btn btn-primary" onClick={() => ready() && onSend(label(), activity, { photos })}>Send {photos.length} photo{photos.length === 1 ? '' : 's'}</button>}
      </>
    }>
      <div className="stack">
        <Field label="What did you practise?" htmlFor="pr-act">
          <select id="pr-act" className="input" value={activity} onChange={(e) => setActivity(e.target.value)}>
            <option value="">Choose…</option>
            {(acts.data?.activities ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
        <Field label="Title (optional)" htmlFor="pr-title">
          <input id="pr-title" className="input" placeholder="e.g. Balayage on mannequin" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <p className="eyebrow">Video</p>
        <div className="grid-2" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={() => ready() && picker.openRecord()}><Video size={18} /> Record video</button>
          <button className="btn btn-ghost" onClick={() => ready() && picker.openChoose()}><Film size={18} /> Choose video</button>
        </div>
        <p className="eyebrow">Or photos (up to {MAX_PRACTICE_PHOTOS})</p>
        {photos.map((f, i) => (
          <div key={`${f.name}-${i}`} className="list-row">
            <ImageIcon size={18} aria-hidden="true" />
            <span className="grow ellipsis small">{f.name} · {sizeLabel(f.size)}</span>
            <button className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setPhotos((cur) => cur.filter((_, k) => k !== i))}><X size={16} /></button>
          </div>
        ))}
        {photos.length < MAX_PRACTICE_PHOTOS && (
          <div className="grid-2" style={{ gap: 10 }}>
            <button className="btn btn-ghost" onClick={photoPicker.openCamera}><Camera size={18} /> Take photo</button>
            <button className="btn btn-ghost" onClick={photoPicker.openChoose}><ImageIcon size={18} /> Choose photos</button>
          </div>
        )}
        <p className="tiny muted">Video: MP4, MOV or WebM, max 100 MB. Photos: JPG, PNG or HEIC, max 15 MB each.</p>
        {picker.inputs}
        {photoPicker.inputs}
      </div>
    </Modal>
  );
}
