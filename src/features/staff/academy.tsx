// Educators (stylists, managers, admins): lesson video library, assignments and the practice grading queue.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, CheckCircle2, Film, FolderUp, ListChecks, Paperclip, Pencil, Plus, Star, Trash2, Upload, Users, Video, X } from 'lucide-react';
import { BulkLessons } from '@/features/growth/imports';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAccess } from '@/lib/access';
import { addDays, shortDate, today, ymd } from '@/lib/format';
import type { User } from '@/lib/types';
import { Avatar, Card, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Spinner, Switch, useToast } from '@/components/ui';
import {
  durationLabel, isLicensedStylist, monthDay, plural, sizeLabel, uploadVideo, UploadProgress, useVideoPicker, VideoPlayer, VideoTile,
  type Lesson, type PlayRequest, type Practice, type Student,
} from './shared';
import {
  FileList, LESSON_FILE_ACCEPT, MAX_LESSON_FILES, PhotoGrid, uploadAcademyFile, useActivities, useClasses, useFilesPicker,
  type StudentClass,
} from './academyFiles';
import { ServicesToConfirm } from './tracking';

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
  const [bulk, setBulk] = useState(false);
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

  async function startUpload(title: string, description: string, videoFile: File | null, files: File[]) {
    setNewLesson(false);
    setUpload({ stage: 'Uploading…', progress: 0 });
    try {
      const fileIds: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setUpload({ stage: `Uploading file ${i + 1} of ${files.length}…`, progress: videoFile ? 0 : i / files.length });
        fileIds.push((await uploadAcademyFile(files[i], 'FILE')).id);
      }
      let videoId: string | null = null;
      if (videoFile) {
        videoId = (await uploadVideo(videoFile, 'LESSON', (p) => setUpload({ stage: 'Uploading video…', progress: p }))).id;
      }
      setUpload({ stage: 'Saving lesson…', progress: 1 });
      const lesson = await api.post<Lesson>('/academy/lessons', { title, description, videoId, fileIds });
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
    <Section title="Lesson library" count={lessons.data?.length}>
      <Load q={lessons}>
        {(list) =>
          list.length === 0 ? (
            <Empty
              icon={<Film size={40} />}
              title="No lessons yet"
              message={canTeach ? 'Add a technique video, PDFs, pictures or slides, then assign it to your students or a class.' : 'Lessons your school adds will appear here.'}
              action={canTeach ? <button className="btn btn-primary btn-sm" disabled={!!upload} onClick={() => setNewLesson(true)}>New lesson</button> : undefined}
            />
          ) : (
            <div className="stack">
              {list.map((l) => {
                const count = l.assignedCount ?? 0;
                const mine = l.createdByName === user.fullName;
                const canDelete = canTeach && (mine || user.activeRole !== 'ROLE_STYLIST');
                const nFiles = l.files?.length ?? 0;
                return (
                  <div key={l.id}>
                  <VideoTile
                    title={l.title || 'Lesson'}
                    filesOnly={!l.video && nFiles > 0}
                    subtitle={[l.video ? sizeLabel(l.video.sizeBytes) : '', nFiles ? plural(nFiles, 'file') : '', count === 0 ? 'not assigned' : `assigned to ${count}`, l.salonId == null ? 'all salons' : ''].filter(Boolean).join(' · ')}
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
                  <FileList files={l.files} />
                  </div>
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
              <Empty icon={<CheckCircle2 size={40} />} title="Nothing waiting" message="New practice videos and photos from students appear here." />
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
                        onClick={() => (s.video ? playVideo(s.title ?? 'Practice', s.video, s.studentName) : setGrading(s))}
                        aria-label={`Watch ${s.studentName}'s practice: ${s.title ?? ''}`}
                      >
                        <span className="bold small" style={{ display: 'block' }}>{s.studentName ?? 'Student'}</span>
                        <span className="tiny muted">{[s.title ?? '', s.activity && s.activity !== s.title ? s.activity : '', s.photos?.length ? plural(s.photos.length, 'photo') : durationLabel(s.video?.durationSeconds), monthDay(s.submittedAt)].filter(Boolean).join(' · ')}</span>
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
        actions={
          <>
            <Link to="/app/tracker" className="btn btn-ghost"><ListChecks size={18} /> Student tracker</Link>
            {canTeach && <button className="btn btn-ghost" disabled={!!upload} onClick={() => setBulk(true)}><FolderUp size={18} /> Import lessons</button>}
            {canTeach && <button className="btn btn-primary" disabled={!!upload} onClick={() => setNewLesson(true)}><Upload size={18} /> New lesson</button>}
          </>
        }
      />
      <BulkLessons open={bulk} onClose={() => setBulk(false)} />
      {upload && (
        <div style={{ marginBottom: 16 }}>
          <UploadProgress stage={upload.stage} progress={upload.progress} note="Videos up to 100 MB, files up to 25 MB. Keep this page open until it finishes." />
        </div>
      )}
      <div className="staff-academy">
        <div className="stack-lg">{library}<ClassesSection canEdit={canTeach} /></div>
        <div className="queue stack-lg">{grading_}{mayGrade && <ServicesToConfirm />}<ActivitiesSection /></div>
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

function NewLessonModal({ onClose, onPicked }: {
  onClose: () => void;
  onPicked: (title: string, description: string, video: File | null, files: File[]) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [video, setVideo] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const picker = useVideoPicker(setVideo);
  const filePicker = useFilesPicker(LESSON_FILE_ACCEPT, (fs) =>
    setFiles((cur) => {
      const all = [...cur, ...fs];
      if (all.length > MAX_LESSON_FILES) toast(`A lesson can have at most ${MAX_LESSON_FILES} files`, true);
      return all.slice(0, MAX_LESSON_FILES);
    }),
  );
  const save = () => {
    if (!title.trim()) return toast('Give the lesson a title', true);
    if (!video && files.length === 0) return toast('Add a video or at least one file', true);
    onPicked(title.trim(), desc.trim(), video, files);
  };
  return (
    <Modal open onClose={onClose} title="New lesson" actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!title.trim() || (!video && files.length === 0)}>Save lesson</button>
      </>
    }>
      <div className="stack">
        <Field label="Title" htmlFor="ls-title">
          <input id="ls-title" className="input" placeholder="e.g. Sectioning for balayage" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What students should notice (optional)" htmlFor="ls-desc">
          <textarea id="ls-desc" className="textarea" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <p className="eyebrow">Video (optional)</p>
        {video ? (
          <div className="list-row">
            <Film size={18} aria-hidden="true" />
            <span className="grow ellipsis small">{video.name} · {sizeLabel(video.size)}</span>
            <button className="icon-btn" aria-label="Remove the video" onClick={() => setVideo(null)}><X size={16} /></button>
          </div>
        ) : (
          <div className="grid-2" style={{ gap: 10 }}>
            <button className="btn btn-ghost" onClick={picker.openRecord}><Video size={18} /> Record</button>
            <button className="btn btn-ghost" onClick={picker.openChoose}><Film size={18} /> Choose video</button>
          </div>
        )}
        <p className="eyebrow">Files (optional)</p>
        {files.map((f, i) => (
          <div key={`${f.name}-${i}`} className="list-row">
            <Paperclip size={18} aria-hidden="true" />
            <span className="grow ellipsis small">{f.name} · {sizeLabel(f.size)}</span>
            <button className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles((cur) => cur.filter((_, k) => k !== i))}><X size={16} /></button>
          </div>
        ))}
        {files.length < MAX_LESSON_FILES && (
          <button className="btn btn-ghost" onClick={filePicker.openChoose}><Paperclip size={18} /> Add PDFs, pictures, slides or documents</button>
        )}
        <p className="tiny muted">Video: MP4, MOV or WebM, max 100 MB. Files: PDF, pictures, PowerPoint, Word, Excel or text, max 25 MB each, up to {MAX_LESSON_FILES}.</p>
        {picker.inputs}
        {filePicker.inputs}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ assign

function AssignModal({ lesson, onClose, onDone }: { lesson: Lesson; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const students = useQuery({ queryKey: ['staff', 'students'], queryFn: () => api.get<Student[]>('/academy/students') });
  const classes = useClasses();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [pickedClasses, setPickedClasses] = useState<Set<number>>(new Set());
  const [due, setDue] = useState('');
  const [requirePractice, setRequirePractice] = useState(true);
  const save = useMutation({
    mutationFn: () => api.post<{ newlyAssigned?: number }>(`/academy/lessons/${lesson.id}/assign`, { studentIds: [...picked], classIds: [...pickedClasses], dueDate: due || null, requirePractice }),
    onSuccess: (r) => {
      const n = r?.newlyAssigned ?? reach;
      toast(n === 0 ? 'Already assigned to them' : `Assigned to ${plural(n, 'student')}`);
      onDone();
    },
    onError: (e) => toast(errorText(e), true),
  });
  // Everyone reached: picked students plus the students of picked classes, each once.
  const reachSet = new Set(picked);
  (classes.data ?? []).filter((c) => pickedClasses.has(c.id)).forEach((c) => c.studentIds.forEach((id) => reachSet.add(id)));
  const reach = reachSet.size;
  const nothing = picked.size === 0 && pickedClasses.size === 0;
  const toggleClass = (id: number, on: boolean) =>
    setPickedClasses((s) => {
      const x = new Set(s);
      if (on) x.add(id);
      else x.delete(id);
      return x;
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
          <button className="btn btn-primary" disabled={nothing || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Assigning…' : nothing ? 'Pick a class or students' : `Assign to ${plural(reach, 'student')}`}
          </button>
        </>
      }
    >
      <div className="stack">
        {(classes.data ?? []).length > 0 && (
          <>
            <p className="eyebrow">Classes</p>
            <div className="staff-picklist">
              {classes.data!.map((c) => (
                <label key={c.id} className="check">
                  <input type="checkbox" checked={pickedClasses.has(c.id)} onChange={(e) => toggleClass(c.id, e.target.checked)} />
                  <Users size={20} aria-hidden="true" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="bold small" style={{ display: 'block' }}>{c.name}</span>
                    <span className="tiny muted">{plural(c.studentIds.length, 'student')}</span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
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
            <p className="bold small">Ask for practice</p>
            <p className="tiny muted">Students send a video or photos of their work for grading.</p>
          </div>
          <Switch label="Ask for practice" checked={requirePractice} onChange={setRequirePractice} />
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
        {submission.title && <p className="small muted">{[submission.title, submission.activity && submission.activity !== submission.title ? submission.activity : ''].filter(Boolean).join(' · ')}</p>}
        <PhotoGrid photos={submission.photos} label={`${submission.studentName ?? 'Student'}'s practice`} />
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

// ------------------------------------------------------------------ classes

function ClassesSection({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const classes = useClasses();
  const [editing, setEditing] = useState<StudentClass | 'new' | null>(null);
  const [deleting, setDeleting] = useState<StudentClass | null>(null);
  const del = useMutation({
    mutationFn: (c: StudentClass) => api.del(`/academy/classes/${c.id}`),
    onSuccess: () => {
      setDeleting(null);
      toast('Class deleted');
      qc.invalidateQueries({ queryKey: ['staff', 'classes'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Section title="Classes" count={classes.data?.length}
      action={canEdit ? <button className="btn btn-ghost btn-sm" onClick={() => setEditing('new')}><Plus size={16} /> New class</button> : undefined}>
      <Load q={classes}>
        {(list) =>
          list.length === 0 ? (
            <Empty icon={<Users size={40} />} title="No classes yet"
              message={canEdit ? 'Group students into classes (for example Juniors) to assign a lesson to all of them at once.' : 'Classes your school creates appear here.'} />
          ) : (
            <Card>
              <div className="list">
                {list.map((c) => (
                  <div key={c.id} className="list-row">
                    <Users size={20} aria-hidden="true" />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <p className="bold small">{c.name} <span className="tiny muted">· {plural(c.studentIds.length, 'student')}</span></p>
                      {c.description && <p className="tiny muted">{c.description}</p>}
                      {c.students.length > 0 && <p className="tiny muted ellipsis">{c.students.map((x) => x.fullName).join(', ')}</p>}
                    </div>
                    {canEdit && (
                      <>
                        <button className="icon-btn" aria-label={`Edit class ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></button>
                        <button className="icon-btn" aria-label={`Delete class ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={16} /></button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )
        }
      </Load>
      {editing && <ClassModal cls={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <Confirm open={!!deleting} title="Delete this class?" danger confirm="Delete" busy={del.isPending}
        message={deleting ? `“${deleting.name}” will be removed. The students and the lessons they already have stay.` : ''}
        onClose={() => setDeleting(null)} onConfirm={() => deleting && del.mutate(deleting)} />
    </Section>
  );
}

function ClassModal({ cls, onClose }: { cls: StudentClass | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const students = useQuery({ queryKey: ['staff', 'students'], queryFn: () => api.get<Student[]>('/academy/students') });
  const [name, setName] = useState(cls?.name ?? '');
  const [desc, setDesc] = useState(cls?.description ?? '');
  const [picked, setPicked] = useState<Set<number>>(new Set(cls?.studentIds ?? []));
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: desc.trim(), studentIds: [...picked] };
      return cls ? api.put(`/academy/classes/${cls.id}`, body) : api.post('/academy/classes', body);
    },
    onSuccess: () => {
      toast(cls ? 'Class saved' : 'Class created');
      qc.invalidateQueries({ queryKey: ['staff', 'classes'] });
      onClose();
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
    <Modal open onClose={onClose} title={cls ? `Edit ${cls.name}` : 'New class'} actions={
      <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save class'}</button>
      </>
    }>
      <div className="stack">
        <Field label="Class name" htmlFor="cl-name">
          <input id="cl-name" className="input" maxLength={80} placeholder="e.g. Juniors – Spring" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Note (optional)" htmlFor="cl-desc">
          <input id="cl-desc" className="input" maxLength={300} placeholder="e.g. Tuesday and Thursday mornings" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Field>
        <p className="eyebrow">Students ({picked.size})</p>
        {students.isLoading ? <Spinner /> : (students.data ?? []).length === 0 ? (
          <p className="muted">No students at your salon yet.</p>
        ) : (
          <div className="staff-picklist">
            {students.data!.map((s) => (
              <label key={s.userId} className="check">
                <input type="checkbox" checked={picked.has(s.userId)} onChange={(e) => toggle(s.userId, e.target.checked)} />
                <Avatar name={s.fullName} size={30} />
                <span className="bold small grow">{s.fullName}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ practice activity list

function ActivitiesSection() {
  const q = useActivities();
  const [editing, setEditing] = useState(false);
  return (
    <Section title="Practice activities & goals" count={q.data?.activities.length}
      action={q.data?.canEdit ? <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}><Pencil size={16} /> Edit list</button> : undefined}>
      <Load q={q}>
        {(a) => (
          <Card>
            <p className="tiny muted" style={{ marginBottom: 8 }}>
              {a.custom ? 'Your school’s list.' : 'The suggested list. Edit it to match your school.'} Students pick one when they send practice,
              and services are counted toward these goals.
            </p>
            <div className="academy-class-names">
              {a.activities.map((x) => <Pill key={x}>{a.goals?.[x] ? `${x} · goal ${a.goals[x]}` : x}</Pill>)}
            </div>
          </Card>
        )}
      </Load>
      {editing && q.data && <ActivitiesModal current={q.data.activities} goals={q.data.goals ?? {}} onClose={() => setEditing(false)} />}
    </Section>
  );
}

function ActivitiesModal({ current, goals, onClose }: { current: string[]; goals: Record<string, number>; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [rows, setRows] = useState(() => current.map((name) => ({ name, goal: goals[name] ? String(goals[name]) : '' })));
  const save = useMutation({
    mutationFn: (list: { name: string; goal: string }[]) =>
      api.put('/academy/activities', {
        activities: list.map((r) => r.name),
        goals: Object.fromEntries(list.filter((r) => Number(r.goal) > 0).map((r) => [r.name, Number(r.goal)])),
      }),
    onSuccess: (_r, list) => {
      toast(list.length ? 'Activities and goals saved' : 'Back to the suggested list');
      qc.invalidateQueries({ queryKey: ['staff', 'activities'] });
      qc.invalidateQueries({ queryKey: ['staff', 'tracker'] });
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const clean = rows.map((r) => ({ name: r.name.trim(), goal: r.goal.trim() })).filter((r) => r.name);
  const badGoal = clean.some((r) => r.goal && !(Number.isInteger(Number(r.goal)) && Number(r.goal) >= 0 && Number(r.goal) <= 10000));
  const set = (i: number, patch: Partial<{ name: string; goal: string }>) => setRows((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <Modal open onClose={onClose} title="Practice activities & goals" wide actions={
      <>
        <button className="btn btn-ghost" onClick={() => save.mutate([])} disabled={save.isPending}>Use suggested list</button>
        <button className="btn btn-primary" onClick={() => save.mutate(clean)} disabled={save.isPending || clean.length === 0 || badGoal}>{save.isPending ? 'Saving…' : 'Save list'}</button>
      </>
    }>
      <div className="stack">
        <p className="tiny muted">
          <ListChecks size={14} aria-hidden="true" /> Goal: how many of each service a student should complete (for example 20 women’s haircuts). Leave it empty for no goal. Up to 60 activities.
        </p>
        <div className="act-rows">
          <div className="act-row act-head tiny muted" aria-hidden="true"><span>Activity</span><span>Goal</span><span /></div>
          {rows.map((r, i) => (
            <div key={i} className="act-row">
              <input className="input" aria-label={`Activity ${i + 1}`} maxLength={80} value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
              <input className="input" aria-label={`Goal for ${r.name || `activity ${i + 1}`}`} type="number" inputMode="numeric" min={0} max={10000}
                placeholder="No goal" value={r.goal} onChange={(e) => set(i, { goal: e.target.value })} />
              <button className="icon-btn" aria-label={`Remove ${r.name || `activity ${i + 1}`}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><X size={16} /></button>
            </div>
          ))}
        </div>
        {rows.length < 60 && (
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setRows((x) => [...x, { name: '', goal: '' }])}><Plus size={16} /> Add activity</button>
        )}
        {badGoal && <p className="tiny" style={{ color: 'var(--danger)' }}>Goals must be whole numbers up to 10,000.</p>}
      </div>
    </Modal>
  );
}
