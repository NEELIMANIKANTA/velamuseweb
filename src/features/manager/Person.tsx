import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, Ban, ClipboardCheck, GraduationCap, Monitor, Pencil, Power, Smartphone } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useMentorWords } from '@/lib/features';
import { ago, longDate, ROLE_LABEL } from '@/lib/format';
import type { Device, User } from '@/lib/types';
import { Avatar, Banner, Card, Confirm, ErrorState, Load, PageHeader, Pill, Section, Spinner, Switch, useToast } from '@/components/ui';
import { useAccess } from '@/lib/access';
import { isAdmin, licenseLabel, teamPath, type MentorBoard } from './shared';
import { PersonModal } from './personForm';
import { CustomRoleCard } from './PersonRoles';
import { SchoolsCard } from './otherSchools';
import { EnrolmentCard } from '../staff/students';

/** One person: details, edit, roles, account on/off, license verification, mentor and devices. */
export default function Person() {
  const { userId } = useParams();
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const q = useQuery({ queryKey: ['manager', 'person', userId], queryFn: () => api.get<User>(`/users/${userId}`), enabled: !!userId });
  const back = (
    <Link to={teamPath(me)} className="btn btn-text btn-sm" style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> {isAdmin(me) ? 'Users' : 'Team'}</Link>
  );

  const toggle = useMutation({
    mutationFn: () => api.patch<User>(`/users/${userId}/toggle-status`),
    onSuccess: (u) => {
      qc.setQueryData(['manager', 'person', userId], u);
      qc.invalidateQueries({ queryKey: ['manager', 'users'] });
      toast(`${u.fullName} is now ${u.active ? 'active' : 'turned off'}`);
      setToggling(false);
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (q.isLoading) return <>{back}<Spinner /></>;
  if (q.error || !q.data) return <>{back}<ErrorState error={errorText(q.error ?? new Error('User not found'))} onRetry={() => q.refetch()} /></>;
  const u = q.data;
  const self = u.userId === me?.userId;
  const onlyClient = u.roles.length === 1 && u.roles[0] === 'ROLE_CLIENT';
  // A student's account goes off and on with their place at the school (Withdraw / Restore below).
  const onlyStudent = u.roles.length === 1 && u.roles[0] === 'ROLE_STUDENT' && !!u.salonId;

  return (
    <>
      {back}
      <PageHeader eyebrow={u.roles.map((r) => ROLE_LABEL[r] ?? r).join(' · ')} title={u.fullName}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setEditing(true)}><Pencil size={16} /> Edit</button>
          {!self && !onlyStudent && (
            <button className={`btn ${u.active === false ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setToggling(true)}
              style={u.active === false ? undefined : { color: 'var(--danger-text)', borderColor: 'var(--danger)' }}>
              <Power size={16} /> {u.active === false ? 'Turn account on' : 'Turn account off'}
            </button>
          )}
        </>} />
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <Card>
            <div className="row">
              <Avatar name={u.fullName} url={u.avatarUrl} size={64} />
              <div className="grow">
                <p className="bold">{u.email}</p>
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  {u.roles.map((r) => <Pill key={r} tone={r === u.activeRole ? 'dark' : 'neutral'}>{ROLE_LABEL[r] ?? r}</Pill>)}
                  {self && <Pill tone="info">You</Pill>}
                </div>
              </div>
            </div>
            <hr className="sep" />
            <div className="list">
              <Row label="Phone" value={u.phone ? `${u.countryCode ?? '+1'} ${u.phone}` : 'Not added'} />
              <Row label="Salon" value={u.salonName ?? (onlyClient ? 'Client (all salons)' : 'Unassigned salon')} />
              <Row label="Sign-in" value={u.authProvider === 'GOOGLE' ? 'Google' : u.authProvider === 'APPLE' ? 'Apple' : u.authProvider === 'DELETED' ? 'Deleted account' : 'Email and password'} />
              <Row label="Account" value={<Pill tone={u.active === false ? 'danger' : 'ok'}>{u.active === false ? 'Off' : 'Active'}</Pill>} />
              {u.createdAt && <Row label="Joined" value={longDate(u.createdAt)} />}
            </div>
          </Card>
          {u.roles.includes('ROLE_STYLIST') && <LicenseCard u={u} />}
          {u.roles.includes('ROLE_STYLIST') && !self && <ApprovalCard u={u} />}
          {u.roles.includes('ROLE_STUDENT') && u.salonId != null && <EnrolmentCard userId={u.userId} />}
          {u.roles.includes('ROLE_STUDENT') && <MentorCard u={u} />}
          <CustomRoleCard u={u} />
          {isAdmin(me) && !u.roles.includes('ROLE_ADMIN') && <SchoolsCard userId={u.userId} />}
        </div>
        <div className="stack-lg">
          <Devices userId={u.userId} />
        </div>
      </div>
      <PersonModal open={editing} onClose={() => setEditing(false)} user={u}
        onSaved={(nu) => { qc.setQueryData<User>(['manager', 'person', userId], nu); }} />
      <Confirm open={toggling} onClose={() => setToggling(false)} danger={u.active !== false}
        title={u.active === false ? 'Turn this account on?' : 'Turn this account off?'}
        confirm={u.active === false ? 'Turn on' : 'Turn off'} busy={toggle.isPending} onConfirm={() => toggle.mutate()}
        message={`Are you sure you want to ${u.active === false ? 'activate' : 'deactivate'} the account for ${u.fullName} (${u.email})?`} />
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="list-row between">
      <span className="small muted">{label}</span>
      <span className="small bold" style={{ textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function LicenseCard({ u }: { u: User }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState<null | 'verify' | 'withdraw'>(null);
  const [error, setError] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: (verify: boolean) =>
      verify ? api.post<User>(`/users/${u.userId}/license/verify`) : api.del<User>(`/users/${u.userId}/license/verify`),
    onSuccess: (nu, verify) => {
      qc.setQueryData(['manager', 'person', String(u.userId)], nu);
      qc.invalidateQueries({ queryKey: ['manager'] });
      toast(verify ? `${u.fullName} can now take clients and supervise students` : 'Verification withdrawn');
      setConfirming(null);
      setError(null);
    },
    onError: (e) => {
      setError(errorText(e));
      setConfirming(null);
    },
  });
  const s = u.licenseStatus ?? 'NONE';
  const [text, tone] = licenseLabel(s);
  return (
    <Card>
      <div className="row between wrap">
        <div className="row"><BadgeCheck size={20} aria-hidden="true" /><p className="bold">{u.fullName}'s license</p></div>
        <Pill tone={tone}>{text}</Pill>
      </div>
      {s === 'NONE' ? (
        <p className="small muted" style={{ marginTop: 10 }}>This stylist has not entered a license yet.</p>
      ) : (
        <>
          <div className="list" style={{ marginTop: 6 }}>
            <Row label="State" value={u.licenseState ?? '-'} />
            <Row label="Number" value={u.licenseNumber ?? '-'} />
            <Row label="Expires" value={u.licenseExpiry ? longDate(u.licenseExpiry) : '-'} />
            {u.licenseVerifiedAt && s === 'VERIFIED' && <Row label="Verified" value={longDate(u.licenseVerifiedAt)} />}
          </div>
          <p className="tiny muted" style={{ marginTop: 8 }}>Look the license up on the state cosmetology board's website before verifying.</p>
        </>
      )}
      {error && <div style={{ marginTop: 10 }}><Banner tone="danger">{error}</Banner></div>}
      {s === 'PENDING' && (
        <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={act.isPending} onClick={() => setConfirming('verify')}>
          <BadgeCheck size={18} /> I checked it: verify license
        </button>
      )}
      {s === 'VERIFIED' && (
        <button className="btn btn-ghost btn-block" style={{ marginTop: 12 }} disabled={act.isPending} onClick={() => setConfirming('withdraw')}>
          <Ban size={18} /> Withdraw verification
        </button>
      )}
      <Confirm open={confirming === 'verify'} onClose={() => setConfirming(null)} title={`Verify ${u.fullName}?`} confirm="Verify"
        busy={act.isPending} onConfirm={() => act.mutate(true)}
        message={<>
          <p>License {u.licenseNumber ?? ''} ({u.licenseState ?? ''}){u.licenseExpiry ? `, expires ${longDate(u.licenseExpiry)}` : ''}.</p>
          <p style={{ marginTop: 10 }}>Only verify after checking the license with the state board.</p>
        </>} />
      <Confirm open={confirming === 'withdraw'} onClose={() => setConfirming(null)} title="Withdraw verification?" confirm="Withdraw" danger
        busy={act.isPending} onConfirm={() => act.mutate(false)}
        message={`For example when the license is suspended or expired. ${u.fullName} can't sign consultations or supervise students until it's verified again.`} />
    </Card>
  );
}

/** Manager switch: this stylist's consultations need approval before signing (e.g. newly licensed). */
function ApprovalCard({ u }: { u: User }) {
  const qc = useQueryClient();
  const toast = useToast();
  const access = useAccess();
  const canChange = access.can('TEAM_MANAGE');
  const on = !!u.needsApproval;
  const set = useMutation({
    mutationFn: (v: boolean) => api.put<User>(`/users/${u.userId}/needs-approval`, { needsApproval: v }),
    onSuccess: (nu, v) => {
      qc.setQueryData(['manager', 'person', String(u.userId)], nu);
      qc.invalidateQueries({ queryKey: ['manager'] });
      toast(v ? `${u.fullName}'s consultations now need approval` : `${u.fullName} can sign on their own again`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Card>
      <div className="row between wrap">
        <div className="row"><ClipboardCheck size={20} aria-hidden="true" /><p className="bold">Consultations need approval</p></div>
        <Pill tone={on ? 'warn' : 'neutral'}>{on ? 'On' : 'Off'}</Pill>
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>
        When on, {u.fullName} sends each consultation for approval before the client sees the plan, like a student.
        A manager or licensed stylist approves it and signs with the client. Useful for newly licensed stylists.
      </p>
      {canChange ? (
        <div className="row between" style={{ marginTop: 10 }}>
          <span className="small bold">{on ? 'Approval needed before signing' : 'Signs on their own'}</span>
          <Switch checked={on} disabled={set.isPending} onChange={(v) => set.mutate(v)} label={`Consultations by ${u.fullName} need approval`} />
        </div>
      ) : (
        <p className="tiny muted" style={{ marginTop: 8 }}>Your role can't change this.</p>
      )}
    </Card>
  );
}

function MentorCard({ u }: { u: User }) {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const salonId = u.salonId;
  const w = useMentorWords(salonId);
  const q = useQuery({
    queryKey: ['manager', 'mentors', salonId],
    queryFn: () => api.get<MentorBoard>(`/leave/mentors${isAdmin(me) && salonId ? `?salonId=${salonId}` : ''}`),
    enabled: salonId != null,
  });
  const assign = useMutation({
    mutationFn: (mentorId: number | null) => api.put<MentorBoard>(`/leave/mentors/${u.userId}`, { mentorUserId: mentorId }),
    onSuccess: (d, mentorId) => {
      qc.setQueryData(['manager', 'mentors', salonId], d);
      toast(mentorId == null ? `${w.Mentor} removed` : `${w.Mentor} saved`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Card>
      <div className="row"><GraduationCap size={20} aria-hidden="true" /><p className="bold">{w.MentorStylist}</p></div>
      <p className="small muted" style={{ margin: '4px 0 12px' }}>The {w.mentor} reviews this student's consultations and approves their leave.</p>
      {salonId == null ? (
        <p className="small muted">Choose the student's salon first (Edit), then pick a stylist there as their {w.mentor}.</p>
      ) : (
        <Load q={q}>
          {(d) => {
            const s = d.students.find((x) => x.userId === u.userId);
            if (!s) return <p className="small muted">This student isn't on the salon's {w.mentor} list (the account may be off).</p>;
            return (
              <select className="select" aria-label={`${w.Mentor} for ${u.fullName}`} value={s.mentorUserId ?? ''} disabled={assign.isPending}
                onChange={(e) => assign.mutate(e.target.value === '' ? null : Number(e.target.value))}>
                <option value="">No {w.mentor}</option>
                {d.stylists.map((st) => <option key={st.userId} value={st.userId}>{st.fullName}{st.licensed ? '' : ' (license not verified)'}</option>)}
              </select>
            );
          }}
        </Load>
      )}
    </Card>
  );
}

function Devices({ userId }: { userId: number }) {
  const q = useQuery({
    queryKey: ['manager', 'devices', userId],
    queryFn: () => api.get<{ totalDevices: number; devices: Device[] }>(`/auth/users/${userId}/devices`),
    retry: false,
  });
  if (q.isError) return null; // not allowed or not available: the app hides it too
  return (
    <Section title="Devices" count={q.data?.devices?.length}>
      <Load q={q}>
        {(d) =>
          !d.devices?.length ? (
            <p className="small muted">No signed-in devices.</p>
          ) : (
            <Card className="tight">
              <div className="list">
                {d.devices.map((dv) => {
                  const Icon = dv.deviceType === 'WEB' ? Monitor : Smartphone;
                  return (
                    <div key={dv.deviceId} className="list-row">
                      <Icon size={18} aria-hidden="true" />
                      <div className="grow">
                        <p className="bold small ellipsis">{dv.deviceName || dv.deviceModel || 'Device'}</p>
                        <p className="tiny muted">{[dv.deviceType, dv.osVersion, dv.appVersion && `v${dv.appVersion}`].filter(Boolean).join(' · ')}{dv.lastLoginAt ? ` · last sign-in ${ago(dv.lastLoginAt)}` : ''}</p>
                      </div>
                      <Pill tone={dv.active === false ? 'neutral' : 'ok'}>{dv.active === false ? 'Signed out' : 'Active'}</Pill>
                    </div>
                  );
                })}
              </div>
            </Card>
          )
        }
      </Load>
    </Section>
  );
}
