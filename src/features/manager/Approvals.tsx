import { useEffect, useState } from 'react';
import { useAccess } from '@/lib/access';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX, CheckCircle2, GraduationCap } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords, useStudentFeatures } from '@/lib/features';
import { ymd, addDays, today } from '@/lib/format';
import { Avatar, Card, Confirm, Empty, ErrorState, Field, Load, Modal, PageHeader, Pill, Section, useToast } from '@/components/ui';
import {
  isAdmin, LEAVE_TYPES, leaveRange, plural, SupervisionQueue, useSalonChoice, type Leave, type MentorBoard,
} from './shared';

/** Leave requests to decide, who is off, student consultations waiting, and each student's mentor. */
export default function Approvals() {
  const { user } = useAuth();
  const { salonId, picker } = useSalonChoice(user);
  const w = useMentorWords(salonId ?? user?.salonId);
  const location = useLocation();
  const access = useAccess();
  const hasStudents = useStudentFeatures(salonId ?? user?.salonId);
  useEffect(() => {
    if (location.hash === '#mentors') {
      const t = setTimeout(() => document.getElementById('mentors')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
      return () => clearTimeout(t);
    }
  }, [location.hash]);
  if (!user) return null;
  return (
    <>
      {access.canAny(['LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS']) ? (
        <PageHeader title={isAdmin(user) ? 'Leave & approvals' : 'Approvals'}
          sub={`Stylists' leave and students' leave for your salon, student consultations waiting for approval, and student ${w.mentor}s.`}
          actions={picker} />
      ) : (
        // An instructor whose role may assign mentors: no leave here.
        <PageHeader title={`Student ${w.mentor}s`} sub={`Choose who guides each student, and approve student consultations waiting for you.`} />
      )}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {access.canAny(['LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS']) && (
          <div>
            <LeaveReview salonId={salonId} />
          </div>
        )}
        <div>
          {access.can('CONSULT_APPROVE') && (
            <Section title="Student consultations">
              <SupervisionQueue showEmpty />
            </Section>
          )}
          {access.can('MENTORS_ASSIGN') && hasStudents && (
            <div id="mentors" style={{ scrollMarginTop: 80 }}>
              <MentorsBoard salonId={salonId} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ leave

function LeaveReview({ salonId }: { salonId: number | null | undefined }) {
  const { user } = useAuth();
  const w = useMentorWords(salonId ?? user?.salonId);
  const qc = useQueryClient();
  const toast = useToast();
  const pending = useQuery({ queryKey: ['manager', 'leave', 'review'], queryFn: () => api.get<Leave[]>('/leave/to-review') });
  const from = ymd(today());
  const to = ymd(addDays(today(), 45));
  const salonQ = isAdmin(user) && salonId ? `&salonId=${salonId}` : '';
  const off = useQuery({
    queryKey: ['manager', 'leave', 'salon', salonId, 'off'],
    queryFn: () => api.get<Leave[]>(`/leave/salon?from=${from}&to=${to}${salonQ}`).then((l) => l.filter((x) => x.status === 'APPROVED')).catch(() => [] as Leave[]),
    enabled: salonId !== undefined,
  });

  const [rejecting, setRejecting] = useState<Leave | null>(null);
  const [approving, setApproving] = useState<Leave | null>(null);
  const [note, setNote] = useState('');
  const decide = useMutation({
    mutationFn: ({ l, approve, note }: { l: Leave; approve: boolean; note?: string }) => api.post<Leave>(`/leave/${l.id}/decision`, { approve, note: note ?? null }),
    onSuccess: (_, v) => {
      toast(v.approve ? 'Leave approved' : 'Leave rejected');
      setRejecting(null);
      setApproving(null);
      qc.invalidateQueries({ queryKey: ['manager', 'leave'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  function approve(l: Leave) {
    if ((l.bookingsAffected ?? 0) > 0) setApproving(l);
    else decide.mutate({ l, approve: true });
  }
  const affected = approving?.bookingsAffected ?? 0;

  return (
    <>
      <Section title="Leave waiting for you" count={pending.data?.length}>
        <Load q={pending}>
          {(list) =>
            list.length === 0 ? (
              <Empty icon={<CheckCircle2 size={40} />} title="No leave requests waiting" />
            ) : (
              <div className="stack">
                {list.map((l) => (
                  <Card key={l.id}>
                    <div className="row">
                      <Avatar name={l.userName} size={38} />
                      <div className="grow">
                        <p className="bold">{l.userName}</p>
                        <p className="small muted">{l.role === 'ROLE_STUDENT' ? 'Student' : 'Stylist'} · {LEAVE_TYPES[l.type] ?? ''}</p>
                      </div>
                    </div>
                    <p className="bold" style={{ marginTop: 10 }}>{leaveRange(l)}</p>
                    {l.reason && <p className="small" style={{ marginTop: 4 }}>“{l.reason}”</p>}
                    {l.role === 'ROLE_STUDENT' && l.mentorName && <p className="tiny muted" style={{ marginTop: 4 }}>{w.Mentor}: {l.mentorName}</p>}
                    {(l.bookingsAffected ?? 0) > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <Pill tone="warn"><CalendarX size={13} aria-hidden="true" /> {plural(l.bookingsAffected!, 'booked client')} in this period</Pill>
                      </div>
                    )}
                    <div className="grid-2" style={{ marginTop: 12, gridTemplateColumns: '1fr 1fr' }}>
                      <button className="btn btn-ghost" disabled={decide.isPending} onClick={() => { setNote(''); setRejecting(l); }}>Reject</button>
                      <button className="btn btn-primary" disabled={decide.isPending} onClick={() => approve(l)}>Approve</button>
                    </div>
                  </Card>
                ))}
              </div>
            )
          }
        </Load>
      </Section>

      {(off.data?.length ?? 0) > 0 && (
        <Section title="Who is off (next 6 weeks)">
          <Card className="tight">
            <div className="list">
              {off.data!.map((l) => (
                <div key={l.id} className="list-row">
                  <Avatar name={l.userName} size={34} />
                  <div className="grow">
                    <p className="bold small">{l.userName}</p>
                    <p className="tiny muted">{l.role === 'ROLE_STUDENT' ? 'Student' : 'Stylist'} · {leaveRange(l)}</p>
                  </div>
                  <Pill>{LEAVE_TYPES[l.type] ?? 'Leave'}</Pill>
                </div>
              ))}
            </div>
          </Card>
        </Section>
      )}

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title={`Reject ${rejecting?.userName ?? ''}'s leave?`}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setRejecting(null)}>Back</button>
          <button className="btn btn-danger" disabled={!note.trim() || decide.isPending}
            onClick={() => rejecting && decide.mutate({ l: rejecting, approve: false, note: note.trim() })}>
            {decide.isPending ? 'Working…' : 'Reject'}
          </button>
        </>}>
        <Field label="Reason" htmlFor="leave-reason" hint={`${note.length}/300`}>
          <textarea id="leave-reason" className="textarea" maxLength={300} value={note} placeholder="Reason, e.g. Two stylists already off that week"
            onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>

      <Confirm open={!!approving} onClose={() => setApproving(null)} title="Approve this leave?" confirm="Approve" busy={decide.isPending}
        onConfirm={() => approving && decide.mutate({ l: approving, approve: true })}
        message={approving && `${approving.userName} has ${plural(affected, 'booked client')} in this period. After approving, move ${affected === 1 ? 'that visit' : 'those visits'} in Bookings.`} />
    </>
  );
}

// ------------------------------------------------------------------ mentors

function MentorsBoard({ salonId }: { salonId: number | null | undefined }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const admin = isAdmin(user);
  const w = useMentorWords(salonId ?? user?.salonId);
  const q = useQuery({
    queryKey: ['manager', 'mentors', salonId],
    queryFn: () => api.get<MentorBoard>(`/leave/mentors${admin && salonId ? `?salonId=${salonId}` : ''}`),
    enabled: salonId !== undefined,
  });
  const assign = useMutation({
    mutationFn: ({ studentId, mentorId }: { studentId: number; mentorId: number | null }) =>
      api.put<MentorBoard>(`/leave/mentors/${studentId}`, { mentorUserId: mentorId }),
    onSuccess: (d, v) => {
      qc.setQueryData(['manager', 'mentors', salonId], d);
      qc.invalidateQueries({ queryKey: ['manager', 'mentors'] });
      toast(v.mentorId == null ? `${w.Mentor} removed` : `${w.Mentor} saved`);
    },
    onError: (e) => toast(errorText(e), true),
  });

  return (
    <Section title={`Student ${w.mentor}s`}>
      <p className="small muted" style={{ marginBottom: 10 }}>Each student's {w.mentorStylist} can approve their leave if their role allows it. {w.school ? 'The school director' : 'The manager'} can too.</p>
      {salonId === null ? (
        <ErrorState error="You are not assigned to a salon yet." />
      ) : (
        <Load q={q}>
          {(d) =>
            d.students.length === 0 ? (
              <Empty icon={<GraduationCap size={40} />} title="No students at this salon yet" />
            ) : (
              <Card className="tight">
                <div className="list">
                  {d.students.map((s) => (
                    <div key={s.userId} className="list-row wrap">
                      <Avatar name={s.fullName} size={36} />
                      <p className="bold grow" style={{ minWidth: 120 }}>{s.fullName}</p>
                      <select className="select" style={{ width: 'min(220px, 100%)' }} aria-label={`${w.Mentor} for ${s.fullName}`}
                        value={s.mentorUserId ?? ''} disabled={assign.isPending}
                        onChange={(e) => {
                          const v = e.target.value === '' ? null : Number(e.target.value);
                          if (v !== s.mentorUserId) assign.mutate({ studentId: s.userId, mentorId: v });
                        }}>
                        <option value="">No {w.mentor}</option>
                        {d.stylists.map((st) => (
                          <option key={st.userId} value={st.userId}>{st.fullName}</option>
                        ))}
                      </select>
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
}
