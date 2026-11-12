// Student: My lessons (progress, watch) and Practice (send a video for grading, read feedback).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Film, MonitorPlay, PlayCircle, Video } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { shortDate, today, ymd, addDays } from '@/lib/format';
import { PlanBanner } from '@/features/billing/shared';
import { Card, Chips, Empty, Field, Load, Modal, PageHeader, Pill, Section, useToast } from '@/components/ui';
import {
  durationLabel, monthDay, sizeLabel, uploadVideo, UploadProgress, useVideoPicker, VideoPlayer, VideoTile,
  type Assignment, type PlayRequest, type Practice,
} from './shared';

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
      toast('This lesson has no video yet', true);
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
                    return (
                      <VideoTile
                        key={a.id}
                        title={a.lesson?.title ?? 'Lesson'}
                        subtitle={fromLine(a)}
                        duration={durationLabel(a.lesson?.video?.durationSeconds)}
                        badge={isNew ? 'New' : null}
                        onPlay={() => open(a)}
                        trailing={a.completed ? <Pill tone="ok">Watched</Pill> : a.requirePractice ? <Pill>Practice</Pill> : undefined}
                      />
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

  async function send(assignment: Assignment | null, title: string, file: File) {
    setNaming(null);
    setUpload({ stage: 'Uploading…', progress: 0 });
    try {
      const video = await uploadVideo(file, 'PRACTICE', (p) => setUpload({ stage: 'Uploading…', progress: p }));
      setUpload({ stage: 'Sending for grading…', progress: 1 });
      await api.post('/academy/my/practice', { assignmentId: assignment?.id ?? null, title, videoId: video.id });
      toast(`Sent for grading (${sizeLabel(video.sizeBytes)})`);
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
          <UploadProgress stage={upload.stage} progress={upload.progress} note="Max 100 MB. Keep this page open until it finishes." />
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
                  <h3 style={{ fontSize: 20 }}>Send a practice video</h3>
                  <p className="small muted" style={{ margin: '6px 0 14px' }}>No practice is due right now. You can still send one for feedback.</p>
                  <button className="btn btn-primary" disabled={!!upload} onClick={() => setNaming({ assignment: null })}><Video size={18} /> Send practice video</button>
                </Card>
              ) : (
                <div className="grid-2" style={{ alignItems: 'start' }}>
                  {open.map((x) => (
                    <Card key={x.id}>
                      <h3 style={{ fontSize: 21 }}>{x.lesson?.title ?? 'Practice'}</h3>
                      <p className="small muted" style={{ margin: '4px 0 14px' }}>
                        {[`For: ${x.lesson?.title ?? 'lesson'}`, x.dueDate ? `due ${monthDay(x.dueDate)}` : null].filter(Boolean).join(' · ')}
                      </p>
                      <button className="btn btn-primary" disabled={!!upload} onClick={() => setNaming({ assignment: x })}><Video size={18} /> Send practice video</button>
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
                        {s.feedback && <p style={{ marginTop: 10, lineHeight: 1.5 }}>“{s.feedback}”</p>}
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
                          onClick={() => watch(s)}
                          style={{ width: '100%', background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                        >
                          <PlayCircle size={22} color="var(--bronze)" aria-hidden="true" />
                          <span className="grow" style={{ minWidth: 0 }}>
                            <span className="bold small" style={{ display: 'block' }}>{s.title ?? 'Practice'}</span>
                            <span className="tiny muted">{[s.submittedAt ? `Sent ${monthDay(s.submittedAt)}` : '', durationLabel(s.video?.durationSeconds)].filter(Boolean).join(' · ')}</span>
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
          onPicked={(title, file) => send(naming.assignment, title, file)}
        />
      )}
      <VideoPlayer play={play} onClose={() => setPlay(null)} />
    </>
  );
}

function NamePracticeModal({ lessonTitle, onClose, onPicked }: { lessonTitle: string | null; onClose: () => void; onPicked: (title: string, file: File) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(lessonTitle ? `${lessonTitle} practice` : '');
  const picker = useVideoPicker((f) => onPicked(title.trim(), f));
  const go = (record: boolean) => {
    if (!title.trim()) {
      toast('Name this practice first', true);
      return;
    }
    if (record) picker.openRecord();
    else picker.openChoose();
  };
  return (
    <Modal open onClose={onClose} title="Name this practice" actions={<button className="btn btn-ghost" onClick={onClose}>Cancel</button>}>
      <div className="stack">
        <Field label="Title" htmlFor="pr-title">
          <input id="pr-title" className="input" placeholder="e.g. Balayage on mannequin" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid-2" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={() => go(true)}><Video size={18} /> Record video</button>
          <button className="btn btn-ghost" onClick={() => go(false)}><Film size={18} /> Choose file</button>
        </div>
        <p className="tiny muted">On a phone, Record opens the camera. MP4, MOV or WebM, max 100 MB.</p>
        {picker.inputs}
      </div>
    </Modal>
  );
}
