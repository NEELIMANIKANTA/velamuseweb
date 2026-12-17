// Putting students with an instructor and in classes, one or many at a time, and moving all of one
// instructor's students to someone else (for example when that instructor leaves).
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords } from '@/lib/features';
import { Field, Modal, useToast } from '@/components/ui';

export interface AssignPerson { userId: number; fullName: string; students: number }
export interface AssignClass { id: number; name: string; students: number }
export interface AssignOptions {
  salonId: number;
  instructors: AssignPerson[];
  left: AssignPerson[];
  classes: AssignClass[];
  canMentor: boolean;
  canClasses: boolean;
}

interface AssignResult { students: number; mentorChanged: number; joined: number; left: number; message: string }

const withSalon = (path: string, salonId?: number | null) =>
  salonId == null ? path : `${path}${path.includes('?') ? '&' : '?'}salonId=${salonId}`;

/** Instructors and classes to choose from; only for people who may assign. */
export function useAssignOptions(salonId: number | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['school', 'assign-options', salonId ?? 'mine'],
    queryFn: () => api.get<AssignOptions>(withSalon('/school/students/assign', salonId)),
    enabled,
    staleTime: 30_000,
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['school'] });
    qc.invalidateQueries({ queryKey: ['manager'] });
    qc.invalidateQueries({ queryKey: ['staff', 'classes'] });
  };
}

/** Pick classes by tapping them. */
function ClassPicker({ label, classes, value, onChange, disabled }: {
  label: string; classes: AssignClass[]; value: number[]; onChange: (v: number[]) => void; disabled?: number[];
}) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      <p className="small bold">{label}</p>
      <div className="chips" role="group" aria-label={label}>
        {classes.map((c) => {
          const on = value.includes(c.id);
          return (
            <button key={c.id} type="button" className="chip" aria-pressed={on} disabled={disabled?.includes(c.id)}
              onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}>
              {c.name} <span className="muted">({c.students})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Set the instructor and classes of the chosen students. */
export function AssignModal({ open, onClose, students, salonId, onDone }: {
  open: boolean; onClose: () => void; students: { userId: number; fullName: string }[]; salonId?: number | null; onDone?: () => void;
}) {
  const { user } = useAuth();
  const w = useMentorWords(salonId ?? user?.salonId);
  const opts = useAssignOptions(salonId, open);
  const toast = useToast();
  const refresh = useRefresh();
  const [mentor, setMentor] = useState('');
  const [add, setAdd] = useState<number[]>([]);
  const [remove, setRemove] = useState<number[]>([]);
  useEffect(() => {
    if (open) { setMentor(''); setAdd([]); setRemove([]); }
  }, [open]);
  const o = opts.data;
  const nothing = mentor === '' && add.length === 0 && remove.length === 0;
  const save = useMutation({
    mutationFn: () => api.post<AssignResult>('/school/students/assign', {
      salonId: salonId ?? null,
      studentIds: students.map((s) => s.userId),
      mentorUserId: mentor && mentor !== 'NONE' ? Number(mentor) : null,
      clearMentor: mentor === 'NONE',
      addClassIds: add,
      removeClassIds: remove,
    }),
    onSuccess: (r) => { toast(r.message); refresh(); onDone?.(); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  const who = students.length === 1 ? students[0].fullName : `${students.length} students`;
  return (
    <Modal open={open} onClose={onClose} title={`Assign ${who}`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={nothing || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </>}>
      {!o ? <p className="small muted">Loading…</p> : (
        <div className="stack">
          {students.length > 1 && (
            <p className="tiny muted">{students.slice(0, 6).map((s) => s.fullName).join(', ')}{students.length > 6 ? ` and ${students.length - 6} more` : ''}</p>
          )}
          {o.canMentor && (
            <Field label={w.Mentor} htmlFor="assign-mentor" hint={`Each student has one ${w.mentor}. They see the student and are told.`}>
              <select id="assign-mentor" className="input" value={mentor} onChange={(e) => setMentor(e.target.value)}>
                <option value="">Keep as it is</option>
                {o.instructors.map((i) => <option key={i.userId} value={i.userId}>{i.fullName} ({i.students} now)</option>)}
                <option value="NONE">No {w.mentor}</option>
              </select>
            </Field>
          )}
          {o.canClasses && (o.classes.length === 0 ? (
            <p className="small muted">No classes yet. Make classes on the Academy page to group students.</p>
          ) : <>
            <ClassPicker label="Add to classes" classes={o.classes} value={add} onChange={setAdd} disabled={remove} />
            <ClassPicker label="Take out of classes" classes={o.classes} value={remove} onChange={setRemove} disabled={add} />
          </>)}
        </div>
      )}
    </Modal>
  );
}

/** Move every student of one instructor to another (or to no instructor). */
export function MoveModal({ open, onClose, from, salonId }: {
  open: boolean; onClose: () => void; from: AssignPerson | null; salonId?: number | null;
}) {
  const { user } = useAuth();
  const w = useMentorWords(salonId ?? user?.salonId);
  const opts = useAssignOptions(salonId, open);
  const toast = useToast();
  const refresh = useRefresh();
  const [to, setTo] = useState('');
  useEffect(() => { if (open) setTo(''); }, [open]);
  const save = useMutation({
    mutationFn: () => api.post<AssignResult & { moved: number }>('/school/students/move', {
      salonId: salonId ?? null, fromUserId: from?.userId, toUserId: to && to !== 'NONE' ? Number(to) : null,
    }),
    onSuccess: (r) => { toast(r.message); refresh(); onClose(); },
    onError: (e) => toast(errorText(e), true),
  });
  if (!from) return null;
  const choices = (opts.data?.instructors ?? []).filter((i) => i.userId !== from.userId);
  return (
    <Modal open={open} onClose={onClose} title={`Move ${from.fullName}'s students`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!to || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Moving…' : `Move ${from.students} student${from.students === 1 ? '' : 's'}`}
        </button>
      </>}>
      <div className="stack">
        <p className="small">All {from.students} of {from.fullName}'s students go to the {w.mentor} you choose. Each of them is told.</p>
        <Field label={`New ${w.mentor}`} htmlFor="move-to">
          <select id="move-to" className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose…</option>
            {choices.map((i) => <option key={i.userId} value={i.userId}>{i.fullName} ({i.students} now)</option>)}
            <option value="NONE">No {w.mentor} for now</option>
          </select>
        </Field>
      </div>
    </Modal>
  );
}
