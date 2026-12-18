import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Mail, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Card, Confirm, Field, Modal, Pill, useToast } from '@/components/ui';
import { useRoleList } from './Roles';
import { isAdmin, useSalons } from './shared';

// One login across several schools: invite someone who already has an account, see the people who belong to this
// school but work in another one now, and (Admin) link a person to any school straight away.

export interface OtherMember {
  membershipId: number;
  userId: number;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  status: 'INVITED' | 'ACTIVE';
  role?: string | null;
  customRoleId?: number | null;
  roleName: string;
  nowAt?: string | null;
  invitedByName?: string | null;
  invitedAt?: string | null;
}

type Base = 'ROLE_STYLIST' | 'ROLE_STUDENT' | 'ROLE_MANAGER';
const BASE_NAME: Record<Base, (school: boolean) => string> = {
  ROLE_STYLIST: (s) => (s ? 'Instructor (built-in)' : 'Stylist'),
  ROLE_STUDENT: () => 'Student',
  ROLE_MANAGER: (s) => (s ? 'School Director (built-in)' : 'Salon manager'),
};

/** The school's roles as choices: its own named roles first, then the built-in ones. Value "ROLE_X" or "ROLE_X:12". */
export function useRoleChoices(salonId: number | null | undefined, admin: boolean, school = true) {
  const roles = useRoleList(salonId ?? null, salonId != null).data?.roles ?? [];
  const bases: Base[] = admin ? ['ROLE_STYLIST', 'ROLE_STUDENT', 'ROLE_MANAGER'] : ['ROLE_STYLIST', 'ROLE_STUDENT'];
  const named = roles.filter((r) => bases.includes(r.baseRole as Base)).map((r) => ({ value: `${r.baseRole}:${r.id}`, label: r.name }));
  return [...named, ...bases.map((b) => ({ value: b, label: BASE_NAME[b](school) }))];
}

export function splitChoice(v: string): { role: string; customRoleId: number | null } {
  const [role, id] = v.split(':');
  return { role, customRoleId: id ? Number(id) : null };
}

/** Invite someone with an existing account. They join only when they accept. */
export function InviteModal({ open, onClose, salonId, email: initialEmail = '', student, programme, startDate, onSent }: {
  open: boolean; onClose: () => void; salonId?: number | null; email?: string; student?: boolean; programme?: string | null; startDate?: string | null;
  onSent?: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const choices = useRoleChoices(salonId ?? user?.salonId, isAdmin(user)).filter((c) => (student ? c.value === 'ROLE_STUDENT' : true));
  const [email, setEmail] = useState(initialEmail);
  const [choice, setChoice] = useState(student ? 'ROLE_STUDENT' : '');
  const send = useMutation({
    mutationFn: () => api.post<{ message: string; emailed: boolean }>('/memberships/invite', {
      email: email.trim(), ...splitChoice(choice || choices[0]?.value || 'ROLE_STYLIST'),
      salonId: isAdmin(user) ? salonId : undefined, programme: student ? programme : undefined, startDate: student ? startDate || undefined : undefined,
    }),
    onSuccess: (r) => {
      toast(r.emailed ? `${r.message} We emailed them too.` : r.message);
      qc.invalidateQueries({ queryKey: ['memberships'] });
      onSent?.();
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open={open} onClose={onClose} title="Invite someone with an account"
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!email.trim() || send.isPending} onClick={() => send.mutate()}><Mail size={16} /> Send invite</button>
      </>}>
      <p className="muted" style={{ marginBottom: 14 }}>
        For someone who already uses Vela Muse, for example at another school. They get the invite in the app and by email, and join only if they accept.
        They keep the same sign-in, and their other schools stay as they are.
      </p>
      <div className="stack">
        <Field label="Their email" htmlFor="inv-email">
          <input id="inv-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Field>
        {!student && (
          <Field label="Role at this school" htmlFor="inv-role">
            <select id="inv-role" className="select" value={choice || choices[0]?.value || ''} onChange={(e) => setChoice(e.target.value)}>
              {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
        )}
      </div>
    </Modal>
  );
}

/** People who belong to this school but work in another one now, and invites waiting for an answer. */
export function OtherSchoolsCard({ salonId }: { salonId?: number | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = isAdmin(user);
  const q = useQuery({
    queryKey: ['memberships', 'school', salonId ?? user?.salonId],
    queryFn: () => api.get<OtherMember[]>(`/memberships/school${admin && salonId ? `?salonId=${salonId}` : ''}`),
    enabled: !admin || salonId != null,
  });
  const choices = useRoleChoices(salonId ?? user?.salonId, admin);
  const [editing, setEditing] = useState<OtherMember | null>(null);
  const [choice, setChoice] = useState('');
  const [ending, setEnding] = useState<OtherMember | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['memberships'] });
  const save = useMutation({
    mutationFn: () => api.put<{ roleName: string }>(`/memberships/${editing!.membershipId}/role`, splitChoice(choice)),
    onSuccess: (r) => {
      toast(`${editing?.fullName} is now ${r.roleName} here`);
      setEditing(null);
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const end = useMutation({
    mutationFn: (m: OtherMember) => api.post<{ message: string }>(`/memberships/${m.membershipId}/end`),
    onSuccess: (r) => {
      toast(r.message);
      setEnding(null);
      refresh();
      qc.invalidateQueries({ queryKey: ['manager', 'users'] });
    },
    onError: (e) => toast(errorText(e), true),
  });
  const list = q.data ?? [];
  if (list.length === 0) return null;
  return (
    <section style={{ marginTop: 28 }} aria-labelledby="other-schools">
      <h2 id="other-schools" className="h3" style={{ marginBottom: 4 }}>Also at this school</h2>
      <p className="small muted" style={{ marginBottom: 12 }}>People who work at another school now and switch here with the school picker, and invites waiting for an answer.</p>
      <div className="grid-2">
        {list.map((m) => (
          <Card key={m.membershipId}>
            <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
              <Avatar name={m.fullName} url={m.avatarUrl} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold ellipsis">{m.fullName}</div>
                <div className="small muted ellipsis">{m.email}</div>
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  <Pill tone="info">{m.roleName}</Pill>
                  {m.status === 'INVITED'
                    ? <Pill tone="warn">Invited{m.invitedByName ? ` by ${m.invitedByName}` : ''}</Pill>
                    : <Pill>Working at {m.nowAt ?? 'another school'} now</Pill>}
                </div>
              </div>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
              {m.status === 'ACTIVE' && m.role !== 'ROLE_STUDENT' && (
                <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(m); setChoice(m.customRoleId ? `${m.role}:${m.customRoleId}` : m.role ?? 'ROLE_STYLIST'); }}>
                  Change role
                </button>
              )}
              <button className="btn btn-ghost btn-sm danger" onClick={() => setEnding(m)}>{m.status === 'INVITED' ? 'Cancel invite' : 'Remove from this school'}</button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Role for ${editing?.fullName ?? ''} at this school`}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>
        </>}>
        <p className="muted" style={{ marginBottom: 12 }}>Only their role here changes. Their role at {editing?.nowAt ?? 'their other school'} stays as it is.</p>
        <Field label="Role at this school" htmlFor="other-role">
          <select id="other-role" className="select" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {choices.filter((c) => !c.value.startsWith('ROLE_STUDENT')).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Field>
      </Modal>
      <Confirm open={!!ending} onClose={() => setEnding(null)} danger busy={end.isPending}
        title={ending?.status === 'INVITED' ? 'Cancel this invite?' : `Remove ${ending?.fullName ?? ''} from this school?`}
        confirm={ending?.status === 'INVITED' ? 'Cancel invite' : 'Remove'}
        onConfirm={() => ending && end.mutate(ending)}
        message={ending?.status === 'INVITED'
          ? `${ending?.fullName} won't be able to accept it.`
          : `Only their place here ends. Their account and their place at ${ending?.nowAt ?? 'their other school'} stay as they are.`} />
    </section>
  );
}

interface PersonSchool { salonId: number; name: string; roleName: string; status: string; current: boolean; membershipId?: number }

/** On a person's page, for the Admin: every school they belong to, linking them to another, and ending a place. */
export function SchoolsCard({ userId }: { userId: number }) {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = isAdmin(user);
  const q = useQuery({ queryKey: ['memberships', 'user', userId], queryFn: () => api.get<PersonSchool[]>(`/memberships/user/${userId}`), enabled: admin });
  const salons = useSalons(admin).data ?? [];
  const [adding, setAdding] = useState(false);
  const [salonId, setSalonId] = useState<number | null>(null);
  const choices = useRoleChoices(salonId, true);
  const [choice, setChoice] = useState('');
  const [ending, setEnding] = useState<PersonSchool | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['memberships'] });
    qc.invalidateQueries({ queryKey: ['manager', 'person'] });
  };
  const link = useMutation({
    mutationFn: () => api.post<{ message: string }>('/memberships/link', { userId, salonId, ...splitChoice(choice || choices[0]?.value || 'ROLE_STYLIST') }),
    onSuccess: (r) => {
      toast(r.message);
      setAdding(false);
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  const end = useMutation({
    mutationFn: (s: PersonSchool) => api.post<{ message: string }>(`/memberships/${s.membershipId}/end`),
    onSuccess: (r) => {
      toast(r.message);
      setEnding(null);
      refresh();
    },
    onError: (e) => toast(errorText(e), true),
  });
  if (!admin) return null;
  const list = (q.data ?? []).filter((s) => s.status !== 'ENDED');
  return (
    <Card>
      <div className="row between" style={{ marginBottom: 10 }}>
        <h2 className="h3">Schools and salons</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => { setAdding(true); setSalonId(null); setChoice(''); }}><Plus size={16} /> Add to a school</button>
      </div>
      {list.length === 0 ? (
        <p className="small muted">Not part of any school or salon.</p>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {list.map((s) => (
            <div key={s.salonId} className="row" style={{ gap: 10 }}>
              <Building2 size={18} aria-hidden="true" />
              <span className="grow">
                <span className="bold" style={{ display: 'block' }}>{s.name}</span>
                <span className="small muted">{s.roleName}{s.current ? ' · working here now' : s.status === 'INVITED' ? ' · invited' : ''}</span>
              </span>
              {s.membershipId != null && list.length > 1 && (
                <button className="btn btn-text btn-sm danger" onClick={() => setEnding(s)}>{s.status === 'INVITED' ? 'Cancel invite' : 'End'}</button>
              )}
            </div>
          ))}
        </div>
      )}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add to a school"
        actions={<>
          <button className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={!salonId || link.isPending} onClick={() => link.mutate()}>Add</button>
        </>}>
        <p className="muted" style={{ marginBottom: 12 }}>They join straight away, with no invite to accept. Their other schools stay as they are.</p>
        <div className="stack">
          <Field label="School or salon" htmlFor="link-salon">
            <select id="link-salon" className="select" value={salonId ?? ''} onChange={(e) => { setSalonId(e.target.value ? Number(e.target.value) : null); setChoice(''); }}>
              <option value="">Choose…</option>
              {salons.filter((s) => !list.some((x) => x.salonId === s.salonId)).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}</option>)}
            </select>
          </Field>
          {salonId != null && (
            <Field label="Role there" htmlFor="link-role">
              <select id="link-role" className="select" value={choice || choices[0]?.value || ''} onChange={(e) => setChoice(e.target.value)}>
                {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
          )}
        </div>
      </Modal>
      <Confirm open={!!ending} onClose={() => setEnding(null)} danger busy={end.isPending}
        title={`End their place at ${ending?.name ?? ''}?`} confirm="End"
        onConfirm={() => ending && end.mutate(ending)}
        message="Their account and their other schools stay. If they're working there now, they move to another of their schools." />
    </Card>
  );
}
