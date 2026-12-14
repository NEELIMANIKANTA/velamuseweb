// Educators (stylists, managers, admins): lesson video library, assignments and the practice grading queue.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, CheckCircle2, Film, Star, Trash2, Upload, Video } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAccess } from '@/lib/access';
import { addDays, shortDate, today, ymd } from '@/lib/format';
import type { User } from '@/lib/types';
import { Avatar, Card, Confirm, Empty, Field, Load, Modal, PageHeader, Section, Spinner, Switch, useToast } from '@/components/ui';
import {
  durationLabel, isLicensedStylist, monthDay, plural, sizeLabel, uploadVideo, UploadProgress, useVideoPicker, VideoPlayer, VideoTile,
  type Lesson, type PlayRequest, type Practice, type Student,
} from './shared';

const canGradeFor = (u: User | null) => !!u && (u.activeRole === 'ROLE_ADMIN' || u.activeRole === 'ROLE_MANAGER' || isLicensedStylist(u));

export function StaffAcademy() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const access = useAccess();
  const mayGrade = access.can('PRACTICE_GRADE');
  const canGrade = mayGrade && canGradeFor(user);
  const canTeach = access.can('LESSONS_MANAGE');
  const [newLesson, setNewLesson] = useState(false);
  const [upload, setUpload] = useState<{ stage: string; progress: number } | null>(null);
  const [assigning, setAssigning] = useState<Lesson | null>(null);
  const [grading, setGrading] = useState<Practice | null>(null);
  const [deleting, setDeleting] = useState<Lesson | null>(null);
  const [play, setPlay] = useState<PlayRequest | null>(null);

  const lessons = useQuery({ queryKey: ['staff', 'lessons'], queryFn: () => api.get<Lesson[]>('/academy/lessons') });
  const queue = useQuery({
    queryKey: ['staff', 'to-grade'],
    queryFn: () => api.get<Practice[]>('/academy/practice/to-grade').catch(() => [] as Practice[]),
    enabled: canGrade,
  });
  const del = useMutation({
    mutationFn: (l: Lesson) => api.del(`/academy/lessons/${l.id}`),
    onSuccess: () => {
      setDeleting(null);
      toast('Lesson deleted');
      qc.invalidateQueries({ queryKey: ['staff', 'lessons'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  async function startUpload(title: string, description: string, file: File) {
    setNewLesson(false);
    setUpload({ stage: 'Uploading…', progress: 0 });
    try {
      const video = await uploadVideo(file, 'LESSON', (p) => setUpload({ stage: 'Uploading…', progress: p }));
      setUpload({ stage: 'Saving lesson…', progress: 1 });
      const lesson = await api.post<Lesson>('/academy/lessons', { title, description, videoId: video.id });
      await qc.invalidateQueries({ queryKey: ['staff', 'lessons'] });
      toast('Lesson saved. Now choose who should watch it.');
      setAssigning(lesson);
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setUpload(null);
    }
  }

  const playVideo = (title: string, video: Lesson['video'], subtitle?: string | null, description?: string | null) => {
    if (!video?.streamPath) return;
    setPlay({ title, streamPath: video.streamPath, subtitle, description });
  };

  if (!user) return null;

  const library = (
    <Section title="Video library" count={lessons.data?.length}>
      <Load q={lessons}>
        {(list) =>
          list.length === 0 ? (
            <Empty
              icon={<Film size={40} />}
              title="No lessons yet"
              message={canTeach ? 'Upload a short technique video, then assign it to your students.' : 'Lessons your school adds will appear here.'}
              action={canTeach ? <button className="btn btn-primary btn-sm" disabled={!!upload} onClick={() => setNewLesson(true)}>Upload lesson</button> : undefined}
            />
          ) : (
            <div className="stack">
              {list.map((l) => {
                const count = l.assignedCount ?? 0;
                const mine = l.createdByName === user.fullName;
                const canDelete = canTeach && (mine || user.activeRole !== 'ROLE_STYLIST');
                return (
                  <VideoTile
                    key={l.id}
                    title={l.title || 'Lesson'}
                    subtitle={[sizeLabel(l.video?.sizeBytes), count === 0 ? 'not assigned' : `assigned to ${count}`, l.salonId == null ? 'all salons' : ''].filter(Boolean).join(' · ')}
                    duration={durationLabel(l.video?.durationSeconds)}
                    onPlay={l.video?.streamPath ? () => playVideo(l.title || 'Lesson', l.video, `By ${l.createdByName ?? 'an educator'}`, l.description) : undefined}
                    trailing={
                      <>
                        {canTeach && <button className="btn btn-ghost btn-sm" onClick={() => setAssigning(l)}>Assign</button>}
                        {canDelete && (
                          <button className="icon-btn" aria-label={`Delete lesson ${l.title}`} onClick={() => setDeleting(l)}>
                            <Trash2 size={18} />
                          </button>
                        )}
                      </>
                    }
                  />
                );
              })}
            </div>
          )
        }
      </Load>
    </Section>
  );

  const grading_ = (
    <Section title="Practice to grade" count={canGrade ? queue.data?.length : undefined}>
      {!mayGrade ? (
        <Empty icon={<BadgeCheck size={40} />} title="Grading isn't part of your role" message="Ask your school director if you should grade student practice." />
      ) : !canGrade ? (
        <Empty icon={<BadgeCheck size={40} />} title="Grading needs a verified license" message="Once your manager verifies your license you can grade student practice." />
      ) : (
        <Load q={queue}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon={<CheckCircle2 size={40} />} title="Nothing waiting" message="New practice videos from students appear here." />
            ) : (
              <Card>
                <div className="list">
                  {list.map((s) => (
                    <div key={s.id} className="list-row">
                      <Avatar name={s.studentName} size={38} />
                      <button
                        type="button"
                        className="grow"
                        style={{ minWidth: 0, background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: s.video?.streamPath ? 'pointer' : 'default', color: 'inherit' }}
                        onClick={() => playVideo(s.title ?? 'Practice', s.video, s.studentName)}
                        aria-label={`Watch ${s.studentName}'s practice: ${s.title ?? ''}`}
                      >
                        <span className="bold small" style={{ display: 'block' }}>{s.studentName ?? 'Student'}</span>
                        <span className="tiny muted">{[s.title ?? '', durationLabel(s.video?.durationSeconds), monthDay(s.submittedAt)].filter(Boolean).join(' · ')}</span>
                      </button>
                      <button className="btn btn-primary btn-sm" onClick={() => setGrading(s)}>Grade</button>
                    </div>
                  ))}
                </div>
              </Card>
            )
          }
        </Load>
      )}
    </Section>
  );

  return (
    <>
      <PageHeader
        eyebrow="Academy"
        title="Lessons & practice"
        actions={canTeach ? <button className="btn btn-primary" disabled={!!upload} onClick={() => setNewLesson(true)}><Upload size={18} /> Upload lesson</button> : undefined}
      />
      {upload && (
        <div style={{ marginBottom: 16 }}>
          <UploadProgress stage={upload.stage} progress={upload.progress} note="Max 100 MB. Keep this page open until it finishes." />
        </div>
      )}
      <div className="staff-academy">
        <div className="stack-lg">{library}</div>
        <div className="queue stack-lg">{grading_}</div>
      </div>

      {newLesson && <NewLessonModal onClose={() => setNewLesson(false)} onPicked={startUpload} />}
      {assigning && (
        <AssignModal
          lesson={assigning}
          onClose={() => setAssigning(null)}
          onDone={() => {
            setAssigning(null);
            qc.invalidateQueries({ queryKey: ['staff', 'lessons'] });
          }}
        />
      )}
      {grading && (
        <GradeModal
          submission={grading}
          onClose={() => setGrading(null)}
          onDone={() => {
            setGrading(null);
            qc.invalidateQueries({ queryKey: ['staff', 'to-grade'] });
          }}
        />
      )}
      <Confirm
        open={!!deleting}
        title="Delete this lesson?"
        message={deleting ? `“${deleting.title}” and its assignments will be removed for every student. This cannot be undone.` : ''}
        confirm="Delete"
        danger
        busy={del.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
      <VideoPlayer play={play} onClose={() => setPlay(null)} />
    </>
  );
}

// ------------------------------------------------------------------ new lesson

function NewLessonModal({ onClose, onPicked }: { onClose: () => void; onPicked: (title: string, description: string, file: File) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const picker = useVideoPicker((f) => onPicked(title.trim(), desc.trim(), f));
  const go = (record: boolean) => {
    if (!title.trim()) {
      toast('Give the lesson a title', true);
      return;
    }
    if (record) picker.openRecord();
    else picker.openChoose();
  };
  return (
    <Modal open onClose={onClose} title="New lesson" actions={<button className="btn btn-ghost" onClick={onClose}>Cancel</button>}>
      <div className="stack">
        <Field label="Title" htmlFor="ls-title">
          <input id="ls-title" className="input" placeholder="e.g. Sectioning for balayage" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What students should notice (optional)" htmlFor="ls-desc">
          <textarea id="ls-desc" className="textarea" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <div className="grid-2" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={() => go(true)}><Video size={18} /> Record</button>
          <button className="btn btn-ghost" onClick={() => go(false)}><Film size={18} /> Choose video</button>
        </div>
        <p className="tiny muted">MP4, MOV or WebM. Max 100 MB.</p>
        {picker.inputs}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ assign

function AssignModal({ lesson, onClose, onDone }: { lesson: Lesson; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const students = useQuery({ queryKey: ['staff', 'students'], queryFn: () => api.get<Student[]>('/academy/students') });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [due, setDue] = useState('');
  const [requirePractice, setRequirePractice] = useState(true);
  const save = useMutation({
    mutationFn: () => api.post<{ newlyAssigned?: number }>(`/academy/lessons/${lesson.id}/assign`, { studentIds: [...picked], dueDate: due || null, requirePractice }),
    onSuccess: (r) => {
      const n = r?.newlyAssigned ?? picked.size;
      toast(n === 0 ? 'Already assigned to them' : `Assigned to ${plural(n, 'student')}`);
      onDone();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const toggle = (id: number, on: boolean) =>
    setPicked((s) => {
      const x = new Set(s);
      if (on) x.add(id);
      else x.delete(id);
      return x;
    });
  return (
    <Modal
      open
      onClose={onClose}
      title={`Assign “${lesson.title}”`}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={picked.size === 0 || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Assigning…' : picked.size === 0 ? 'Pick students' : `Assign to ${plural(picked.size, 'student')}`}
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="eyebrow">Students</p>
        {students.isLoading ? (
          <Spinner />
        ) : students.error ? (
          <p className="small" style={{ color: 'var(--danger-text)' }}>{errorText(students.error)}</p>
        ) : (students.data ?? []).length === 0 ? (
          <p className="muted">No students at your salon yet.</p>
        ) : (
          <div className="staff-picklist">
            {students.data!.map((s) => (
              <label key={s.userId} className="check">
                <input type="checkbox" checked={picked.has(s.userId)} onChange={(e) => toggle(s.userId, e.target.checked)} />
                <Avatar name={s.fullName} size={30} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="bold small" style={{ display: 'block' }}>{s.fullName}</span>
                  {s.email && <span className="tiny muted">{s.email}</span>}
                </span>
              </label>
            ))}
          </div>
        )}
        <Field label="Due date (optional)" htmlFor="as-due" hint={due ? `Due ${shortDate(due)}` : undefined}>
          <input id="as-due" type="date" className="input" min={ymd(today())} max={ymd(addDays(today(), 365))} value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <div className="row-top">
          <div className="grow">
            <p className="bold small">Ask for a practice video</p>
            <p className="tiny muted">Students record themselves and send it for grading.</p>
          </div>
          <Switch label="Ask for a practice video" checked={requirePractice} onChange={setRequirePractice} />
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ grade

const GRADE_LABELS = ['', 'Needs a redo', 'Developing', 'Good', 'Very good', 'Salon ready'];

function GradeModal({ submission, onClose, onDone }: { submission: Practice; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [grade, setGrade] = useState(0);
  const [feedback, setFeedback] = useState('');
  const save = useMutation({
    mutationFn: () => api.post(`/academy/practice/${submission.id}/grade`, { grade, feedback: feedback.trim() }),
    onSuccess: () => {
      toast(`Feedback sent to ${submission.studentName ?? 'the student'}`);
      onDone();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const ready = grade > 0 && feedback.trim().length > 0 && !save.isPending;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Grade ${submission.studentName ?? ''}`}
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!ready} onClick={() => save.mutate()}>{save.isPending ? 'Sending…' : 'Send feedback'}</button>
        </>
      }
    >
      <div className="stack">
        {submission.title && <p className="small muted">{submission.title}</p>}
        <div className="staff-stars" role="group" aria-label="Grade">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} of 5`} aria-pressed={n <= grade} onClick={() => setGrade(n)}>
              <Star size={32} fill={n <= grade ? 'currentColor' : 'none'} />
            </button>
          ))}
        </div>
        {grade > 0 && <p className="bold small" style={{ color: 'var(--bronze)' }}>{grade} / 5 · {GRADE_LABELS[grade]}</p>}
        <Field label="Feedback (required)" htmlFor="gr-fb">
          <textarea id="gr-fb" className="textarea" rows={4} placeholder="What went well, and one thing to improve" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
