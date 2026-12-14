// Leave: stylists and students ask for time off; a mentor stylist reviews their students' leave.
import { useState } from 'react';
import { useAccess } from '@/lib/access';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CalendarX2, CheckCircle2, Plane, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords } from '@/lib/features';
import { addDays, shortDate, today, ymd } from '@/lib/format';
import { Avatar, Card, Chips, Confirm, Empty, Field, Load, Modal, PageHeader, Pill, Section, Segmented, useToast } from '@/components/ui';
import { plural, type Leave } from './shared';

const TYPES: Record<string, string> = { VACATION: 'Vacation', SICK: 'Sick', PERSONAL: 'Personal', OTHER: 'Other' };

function range(l: Pick<Leave, 'startDate' | 'endDate' | 'days'>): string {
  if (!l.startDate || !l.endDate) return '';
  return l.startDate === l.endDate ? `${shortDate(l.startDate)} · 1 day` : `${shortDate(l.startDate)} – ${shortDate(l.endDate)} · ${l.days ?? 1} days`;
}

function StatusPill({ status }: { status?: string }) {
  switch (status) {
    case 'APPROVED':
      return <Pill tone="ok">Approved</Pill>;
    case 'REJECTED':
      return <Pill tone="danger">Rejected</Pill>;
    case 'CANCELLED':
      return <Pill>Cancelled</Pill>;
    default:
      return <Pill tone="warn">Waiting</Pill>;
  }
}

export function StaffLeave() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const access = useAccess();
  // Stylists whose role lets them approve students' leave (their own students, or everyone's) get a second tab.
  const isStylist = user?.activeRole === 'ROLE_STYLIST' && access.canAny(['LEAVE_APPROVE_MENTEES', 'LEAVE_APPROVE_STUDENTS']);
  const review = useQuery({
    queryKey: ['staff', 'leave', 'to-review'],
    queryFn: () => api.get<Leave[]>('/leave/to-review'),
    enabled: isStylist,
  });
  const tab = isStylist && params.get('tab') === 'students' ? 'students' : 'mine';
  const waiting = review.data?.length ?? 0;
  return (
    <>
      {isStylist && (
        <div style={{ marginBottom: 16, maxWidth: 420 }}>
          <Segmented
            label="Leave"
            value={tab}
            onChange={(v) => setParams(v === 'students' ? { tab: 'students' } : {}, { replace: true })}
            options={[
              { value: 'mine', label: 'My leave' },
              { value: 'students', label: waiting ? `Student leave (${waiting})` : 'Student leave' },
            ]}
          />
        </div>
      )}
      {tab === 'students' ? <StudentLeaveReview /> : <MyLeave />}
    </>
  );
}

// ------------------------------------------------------------------ my leave

function MyLeave() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const isStudent = user?.activeRole === 'ROLE_STUDENT';
  const w = useMentorWords(user?.salonId);
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState<Leave | null>(null);
  const q = useQuery({ queryKey: ['staff', 'leave', 'mine'], queryFn: () => api.get<Leave[]>('/leave/mine') });
  const cancel = useMutation({
    mutationFn: (l: Leave) => api.post(`/leave/${l.id}/cancel`),
    onSuccess: () => {
      setCancelling(null);
      toast('Leave cancelled');
      qc.invalidateQueries({ queryKey: ['staff', 'leave'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const t = ymd(today());
  const items = q.data ?? [];
  const upcoming = items.filter((l) => l.endDate >= t && (l.status === 'PENDING' || l.status === 'APPROVED'));
  const past = items.filter((l) => !upcoming.includes(l));

  const card = (l: Leave, canCancel = false) => (
    <Card key={l.id}>
      <div className="row between wrap">
        <p className="bold">{TYPES[l.type] ?? 'Leave'}</p>
        <StatusPill status={l.status} />
      </div>
      <p className="small muted" style={{ marginTop: 4 }}>{range(l)}</p>
      {l.reason && <p className="small" style={{ marginTop: 6 }}>“{l.reason}”</p>}
      {l.decidedByName ? (
        <p className="small" style={{ marginTop: 6, color: l.status === 'REJECTED' ? 'var(--danger-text)' : 'var(--ok-text)' }}>
          {l.status === 'APPROVED' ? 'Approved' : 'Decided'} by {l.decidedByName}
          {l.decisionNote ? `: ${l.decisionNote}` : ''}
        </p>
      ) : l.status === 'PENDING' && isStudent && l.mentorName ? (
        <p className="small muted" style={{ marginTop: 6 }}>{w.school ? 'Waiting for approval' : `Waiting for ${l.mentorName} or the salon manager`}</p>
      ) : null}
      {canCancel && (
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
          <button className="btn btn-text btn-sm" onClick={() => setCancelling(l)}>Cancel request</button>
        </div>
      )}
    </Card>
  );

  return (
    <>
      <PageHeader
        eyebrow={isStudent ? 'Student' : 'Stylist'}
        title="My leave"
        sub={isStudent
          ? (w.school ? 'Your leave request goes to the people at your school who approve leave.' : `Your ${w.mentorStylist} or the salon manager approves your leave.`)
          : "Your salon manager approves your leave. While you are on approved leave, clients can't book you."}
        actions={<button className="btn btn-primary" onClick={() => setAsking(true)}><Plus size={18} /> Request leave</button>}
      />
      <Load q={q}>
        {(list) =>
          list.length === 0 ? (
            <Empty icon={<Plane size={40} />} title="No leave requests yet" message='Use "Request leave" to ask for time off.' />
          ) : (
            <div className="grid-2" style={{ alignItems: 'start' }}>
              {upcoming.length > 0 && (
                <Section title="Upcoming">
                  <div className="stack">{upcoming.map((l) => card(l, true))}</div>
                </Section>
              )}
              {past.length > 0 && (
                <Section title="Earlier">
                  <div className="stack">{past.map((l) => card(l))}</div>
                </Section>
              )}
            </div>
          )
        }
      </Load>
      {asking && (
        <RequestLeave
          onClose={() => setAsking(false)}
          onSent={() => {
            setAsking(false);
            toast(isStudent ? (w.school ? 'Leave request sent' : `Sent to your ${w.mentorStylist} and the salon manager`) : 'Sent to your salon manager');
            qc.invalidateQueries({ queryKey: ['staff', 'leave'] });
          }}
        />
      )}
      <Confirm
        open={!!cancelling}
        title="Cancel this leave?"
        message={cancelling ? range(cancelling) : ''}
        confirm="Cancel leave"
        busy={cancel.isPending}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel.mutate(cancelling)}
      />
    </>
  );
}

function RequestLeave({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const toast = useToast();
  const min = ymd(today());
  const max = ymd(addDays(today(), 365));
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [type, setType] = useState('VACATION');
  const [reason, setReason] = useState('');
  const send = useMutation({
    mutationFn: () => api.post('/leave', { startDate: start, endDate: end, type, reason: reason.trim() || null }),
    onSuccess: onSent,
    onError: (e) => toast(errorText(e), true),
  });
  const valid = !!start && !!end && end >= start;
  const days = valid ? Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1 : 0;
  return (
    <Modal
      open
      onClose={onClose}
      title="Request leave"
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!valid || send.isPending} onClick={() => send.mutate()}>{send.isPending ? 'Sending…' : 'Send request'}</button>
        </>
      }
    >
      <div className="stack">
        <div className="grid-2">
          <Field label="First day off" htmlFor="lv-start">
            <input id="lv-start" type="date" className="input" min={min} max={max} value={start} onChange={(e) => {
              setStart(e.target.value);
              if (!end || end < e.target.value) setEnd(e.target.value);
            }} />
          </Field>
          <Field label="Last day off" htmlFor="lv-end" error={start && end && end < start ? "The last day can't be before the first day" : null}>
            <input id="lv-end" type="date" className="input" min={start || min} max={max} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        {valid && <p className="small bold">{start === end ? `${shortDate(start)} · 1 day` : `${shortDate(start)} – ${shortDate(end)} · ${days} days`}</p>}
        <div className="field">
          <span className="label">Type</span>
          <Chips label="Type of leave" value={type} onChange={setType} options={Object.entries(TYPES).map(([value, label]) => ({ value, label }))} />
        </div>
        <Field label="Reason (optional)" htmlFor="lv-reason">
          <textarea id="lv-reason" className="textarea" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ review (mentor stylist)

function StudentLeaveReview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [rejecting, setRejecting] = useState<Leave | null>(null);
  const [note, setNote] = useState('');
  const [approving, setApproving] = useState<Leave | null>(null);
  const isManager = user?.activeRole === 'ROLE_MANAGER' || user?.activeRole === 'ROLE_ADMIN';
  const w = useMentorWords(user?.salonId);
  const everyStudent = useAccess().can('LEAVE_APPROVE_STUDENTS');

  const pending = useQuery({ queryKey: ['staff', 'leave', 'to-review'], queryFn: () => api.get<Leave[]>('/leave/to-review') });
  const off = useQuery({
    queryKey: ['staff', 'leave', 'salon'],
    queryFn: () =>
      api.get<Leave[]>(`/leave/salon?from=${ymd(today())}&to=${ymd(addDays(today(), 45))}`).then((l) => l.filter((x) => x.status === 'APPROVED')).catch(() => [] as Leave[]),
  });
  const decide = useMutation({
    mutationFn: ({ l, approve, note }: { l: Leave; approve: boolean; note?: string | null }) => api.post<Leave>(`/leave/${l.id}/decision`, { approve, note: note ?? null }),
    onSuccess: (_r, v) => {
      setRejecting(null);
      setApproving(null);
      toast(v.approve ? 'Leave approved' : 'Leave rejected');
      qc.invalidateQueries({ queryKey: ['staff', 'leave'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const approve = (l: Leave) => ((l.bookingsAffected ?? 0) > 0 ? setApproving(l) : decide.mutate({ l, approve: true }));
  const roleLabel = (l: Leave) => (l.role === 'ROLE_STUDENT' ? 'Student' : 'Stylist');

  return (
    <>
      <PageHeader
        eyebrow={everyStudent ? 'All students' : w.school ? 'Your students' : 'Students you mentor'}
        title="Student leave"
        sub={isManager ? "Stylists' leave and students' leave for your salon." : everyStudent ? 'Leave requests from every student at your salon.' : w.school ? 'Leave requests from your students.' : 'Leave requests from the students you mentor.'}
      />
      <div className="stack-lg">
        <Section title="Waiting for you" count={pending.data?.length}>
          <Load q={pending}>
            {(list) =>
              list.length === 0 ? (
                <Empty icon={<CheckCircle2 size={40} />} title="No leave requests waiting" />
              ) : (
                <div className="grid-2" style={{ alignItems: 'start' }}>
                  {list.map((l) => {
                    const affected = l.bookingsAffected ?? 0;
                    return (
                      <Card key={l.id}>
                        <div className="row">
                          <Avatar name={l.userName} size={38} />
                          <div className="grow">
                            <p className="bold">{l.userName}</p>
                            <p className="tiny muted">{roleLabel(l)} · {TYPES[l.type] ?? ''}</p>
                          </div>
                        </div>
                        <p className="bold small" style={{ marginTop: 10 }}>{range(l)}</p>
                        {l.reason && <p className="small" style={{ marginTop: 4 }}>“{l.reason}”</p>}
                        {affected > 0 && (
                          <div style={{ marginTop: 8 }}>
                            <Pill tone="warn"><CalendarX2 size={14} aria-hidden="true" /> {plural(affected, 'booked client')} in this period</Pill>
                          </div>
                        )}
                        <div className="grid-2" style={{ marginTop: 12, gap: 10 }}>
                          <button className="btn btn-ghost" disabled={decide.isPending} onClick={() => { setNote(''); setRejecting(l); }}>Reject</button>
                          <button className="btn btn-primary" disabled={decide.isPending} onClick={() => approve(l)}>Approve</button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )
            }
          </Load>
        </Section>
        {(off.data?.length ?? 0) > 0 && (
          <Section title="Who is off (next 6 weeks)">
            <Card>
              <div className="list">
                {off.data!.map((l) => (
                  <div key={l.id} className="list-row">
                    <Avatar name={l.userName} size={34} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <p className="bold small">{l.userName}</p>
                      <p className="tiny muted">{roleLabel(l)} · {range(l)}</p>
                    </div>
                    <Pill>{TYPES[l.type] ?? 'Leave'}</Pill>
                  </div>
                ))}
              </div>
            </Card>
          </Section>
        )}
      </div>

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={`Reject ${rejecting?.userName ?? ''}'s leave?`}
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => setRejecting(null)}>Back</button>
            <button className="btn btn-danger" disabled={!note.trim() || decide.isPending} onClick={() => rejecting && decide.mutate({ l: rejecting, approve: false, note: note.trim() })}>Reject</button>
          </>
        }
      >
        <Field label="Reason" htmlFor="lv-note" hint="The person sees this.">
          <textarea id="lv-note" className="textarea" rows={3} maxLength={300} placeholder="Reason, e.g. Two stylists already off that week" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
      <Confirm
        open={!!approving}
        title="Approve this leave?"
        message={approving ? `${approving.userName} has ${plural(approving.bookingsAffected ?? 0, 'booked client')} in this period. After approving, move ${(approving.bookingsAffected ?? 0) === 1 ? 'that visit' : 'those visits'} in Bookings.` : ''}
        confirm="Approve"
        busy={decide.isPending}
        onClose={() => setApproving(null)}
        onConfirm={() => approving && decide.mutate({ l: approving, approve: true })}
      />
    </>
  );
}
