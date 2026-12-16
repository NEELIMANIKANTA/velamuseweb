import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAccess, type Permission } from '@/lib/access';
import { ROLE_LABEL } from '@/lib/format';
import type { Role } from '@/lib/types';
import { Banner, Card, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Spinner, useToast } from '@/components/ui';
import { plural, useSalonChoice } from './shared';

export type BaseRole = 'ROLE_MANAGER' | 'ROLE_STYLIST' | 'ROLE_STUDENT';

export interface CustomRole {
  id: number;
  name: string;
  description?: string | null;
  baseRole: BaseRole;
  salonId: number | null;
  everySalon: boolean;
  permissions: Permission[];
  members: number;
  editable: boolean;
  /** "SCHOOL_DIRECTOR" / "INSTRUCTOR" for the roles every school gets; they can be changed but not deleted. */
  standard?: string | null;
  createdByName?: string | null;
}

export interface RoleList {
  salonId: number | null;
  roles: CustomRole[];
  defaults: Record<BaseRole, Permission[]>;
  canEdit: boolean;
}

export interface PermissionInfo {
  key: Permission;
  group: string;
  label: string;
  description: string;
  allowedFor: BaseRole[];
  defaultFor: BaseRole[];
}

export const BASES: BaseRole[] = ['ROLE_MANAGER', 'ROLE_STYLIST', 'ROLE_STUDENT'];

export const BASE_HINT: Record<BaseRole, string> = {
  ROLE_MANAGER: 'Runs the salon or school. Sees the manager screens.',
  ROLE_STYLIST: 'Works with clients and guides students. Sees the stylist screens.',
  ROLE_STUDENT: 'Learns and practises. Sees the student screens.',
};

/** Ready-made starting points; the person can change anything before saving. */
const TEMPLATES: { name: string; description: string; baseRole: BaseRole; permissions: Permission[] }[] = [
  {
    // Same as the server's standard "School Director" (everything a manager may do).
    name: 'School Director', baseRole: 'ROLE_MANAGER', description: 'Runs the school: approves all leave, manages the team and roles, and sees analytics and settings.',
    permissions: ['LEAVE_VIEW', 'LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS', 'MENTORS_ASSIGN', 'CONSULT_APPROVE', 'LESSONS_MANAGE',
      'PRACTICE_GRADE', 'STUDENTS_MANAGE', 'TEAM_MANAGE', 'ROLES_MANAGE', 'ANALYTICS_VIEW', 'SALON_SETTINGS', 'CONTENT_MANAGE', 'MEMBERSHIPS_MANAGE'],
  },
  {
    name: 'Instructor', baseRole: 'ROLE_STYLIST', description: 'Teaches students and approves their consultations. Does not approve leave.',
    permissions: ['LEAVE_VIEW', 'CONSULT_APPROVE'],
  },
  {
    name: 'Lead instructor', baseRole: 'ROLE_STYLIST', description: 'An instructor who also approves every student\'s leave.',
    permissions: ['LEAVE_VIEW', 'CONSULT_APPROVE', 'LEAVE_APPROVE_STUDENTS'],
  },
  { name: 'Student', baseRole: 'ROLE_STUDENT', description: 'A student at the school.', permissions: [] },
];

export const ROLES_KEY = ['roles'] as const;

export function usePermissionCatalog() {
  return useQuery({ queryKey: [...ROLES_KEY, 'catalog'], queryFn: () => api.get<PermissionInfo[]>('/roles/permissions'), staleTime: 30 * 60_000 });
}

export function useRoleList(salonId: number | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [...ROLES_KEY, 'list', salonId ?? 'all'],
    queryFn: () => api.get<RoleList>(`/roles${salonId != null ? `?salonId=${salonId}` : ''}`),
    enabled: enabled && salonId !== undefined,
  });
}

/** Create roles like School Director or Instructor, choose what each can do, and see how many people hold them. */
export default function Roles() {
  const { user } = useAuth();
  const { admin, salonId, picker, salons } = useSalonChoice(user, true);
  const access = useAccess();
  const list = useRoleList(salonId);
  const catalog = usePermissionCatalog();
  const [editing, setEditing] = useState<Partial<CustomRole> | null>(null);
  const [deleting, setDeleting] = useState<CustomRole | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const del = useMutation({
    mutationFn: (r: CustomRole) => api.del<void>(`/roles/${r.id}`),
    onSuccess: (_v, r) => {
      toast(`${r.name} deleted`);
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ROLES_KEY });
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (!user) return null;
  if (!access.can('ROLES_MANAGE') && !admin) {
    return <Empty icon={<KeyRound size={40} />} title="Roles aren't available for your role" message="Ask your salon manager if you need to change roles." />;
  }
  const salonName = (id: number | null) => (id == null ? 'Every salon' : salons.find((s) => s.salonId === id)?.name ?? 'This salon');
  const canEdit = list.data?.canEdit ?? false;
  const bases = admin ? BASES : (['ROLE_STYLIST', 'ROLE_STUDENT'] as BaseRole[]);

  return (
    <>
      <PageHeader title="Roles"
        sub="Make roles like School Director or Instructor and choose what each one can do. Give a role to someone from their page in Team."
        actions={<>
          {picker}
          {canEdit && <button className="btn btn-primary" onClick={() => setEditing({ baseRole: bases[0], permissions: [] })}><Plus size={16} /> New role</button>}
        </>} />
      {list.isLoading || catalog.isLoading ? <Spinner /> : list.error || catalog.error ? (
        <ErrorState error={errorText(list.error ?? catalog.error)} onRetry={() => { list.refetch(); catalog.refetch(); }} />
      ) : list.data && catalog.data ? (
        <div className="stack-lg">
          {list.data.roles.length === 0 && (
            <Banner tone="info">
              No custom roles yet. Everyone uses the built-in roles below. Start with a ready-made role:
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                {TEMPLATES.filter((t) => bases.includes(t.baseRole)).map((t) => (
                  <button key={t.name} className="btn btn-ghost btn-sm" disabled={!canEdit}
                    onClick={() => setEditing({ name: t.name, description: t.description, baseRole: t.baseRole, permissions: t.permissions })}>
                    <Plus size={14} /> {t.name}
                  </button>
                ))}
              </div>
            </Banner>
          )}
          {BASES.map((base) => {
            const rows = list.data!.roles.filter((r) => r.baseRole === base);
            return (
              <Section key={base} title={`Built on ${ROLE_LABEL[base]}`} count={rows.length}>
                <p className="small muted" style={{ marginBottom: 10 }}>{BASE_HINT[base]}</p>
                <div className="grid-2">
                  <RoleCard catalog={catalog.data!} role={{
                    id: 0, name: ROLE_LABEL[base], baseRole: base, salonId: null, everySalon: true, members: -1, editable: false,
                    permissions: list.data!.defaults[base] ?? [],
                    description: `Built-in. Anyone who is a ${ROLE_LABEL[base].toLowerCase()} without a custom role can do this.`,
                  }} />
                  {rows.map((r) => (
                    <RoleCard key={r.id} role={r} catalog={catalog.data!} scope={admin ? salonName(r.salonId) : r.everySalon ? 'Set by Vela Muse' : undefined}
                      onEdit={r.editable ? () => setEditing(r) : undefined} onDelete={r.editable && !r.standard ? () => setDeleting(r) : undefined} />
                  ))}
                </div>
              </Section>
            );
          })}
        </div>
      ) : null}
      {editing && catalog.data && (
        <RoleEditor key={editing.id ?? 'new'} initial={editing} catalog={catalog.data} bases={bases} admin={admin}
          salonId={salonId ?? null} salons={salons} onClose={() => setEditing(null)} />
      )}
      <Confirm open={!!deleting} onClose={() => setDeleting(null)} danger confirm="Delete role" busy={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)} title={`Delete ${deleting?.name ?? ''}?`}
        message={deleting && (deleting.members > 0
          ? `${plural(deleting.members, 'person', 'people')} will go back to the built-in ${ROLE_LABEL[deleting.baseRole]} role and what it can do.`
          : 'Nobody has this role yet.')} />
    </>
  );
}

function RoleCard({ role, catalog, scope, onEdit, onDelete }: {
  role: CustomRole; catalog: PermissionInfo[]; scope?: string; onEdit?: () => void; onDelete?: () => void;
}) {
  const allowed = catalog.filter((p) => p.allowedFor.includes(role.baseRole));
  const has = new Set(role.permissions);
  const builtIn = role.id === 0;
  return (
    <Card>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <KeyRound size={18} aria-hidden="true" />
          <p className="bold">{role.name}</p>
          {builtIn ? <Pill>Built-in</Pill> : <Pill tone="info">{ROLE_LABEL[role.baseRole]} screens</Pill>}
          {role.standard && <Pill tone="ok">School role</Pill>}
          {scope && <Pill tone="neutral">{scope}</Pill>}
        </div>
        {(onEdit || onDelete) && (
          <div className="row" style={{ gap: 4 }}>
            {onEdit && <button className="btn btn-text btn-sm" onClick={onEdit} aria-label={`Edit ${role.name}`}><Pencil size={15} /> Edit</button>}
            {onDelete && <button className="btn btn-text btn-sm" onClick={onDelete} aria-label={`Delete ${role.name}`} style={{ color: 'var(--danger-text)' }}><Trash2 size={15} /></button>}
          </div>
        )}
      </div>
      {role.description && <p className="small muted" style={{ marginTop: 6 }}>{role.description}</p>}
      {!builtIn && <p className="tiny muted" style={{ marginTop: 6 }}><Users size={12} aria-hidden="true" /> {plural(role.members, 'person', 'people')}</p>}
      {allowed.length === 0 ? (
        <p className="small muted" style={{ marginTop: 10 }}>No extra permissions for this kind of role yet.</p>
      ) : (
        <ul className="role-perms" style={{ marginTop: 10 }}>
          {allowed.map((p) => (
            <li key={p.key} className={has.has(p.key) ? 'on' : 'off'}>
              <span aria-hidden="true">{has.has(p.key) ? '✓' : '–'}</span>
              <span className="small">{p.label}</span>
              <span className="sr-only">{has.has(p.key) ? 'allowed' : 'not allowed'}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RoleEditor({ initial, catalog, bases, admin, salonId, salons, onClose }: {
  initial: Partial<CustomRole>; catalog: PermissionInfo[]; bases: BaseRole[]; admin: boolean; salonId: number | null;
  salons: { salonId: number; name: string }[]; onClose: () => void;
}) {
  const isNew = !initial.id;
  const access = useAccess();
  const [name, setName] = useState(initial.name ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [base, setBase] = useState<BaseRole>(initial.baseRole ?? bases[0]);
  const [perms, setPerms] = useState<Set<Permission>>(new Set(initial.permissions ?? []));
  const [scope, setScope] = useState<number | null>(isNew ? salonId : initial.salonId ?? null);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const allowed = useMemo(() => catalog.filter((p) => p.allowedFor.includes(base)), [catalog, base]);
  const groups = useMemo(() => [...new Set(allowed.map((p) => p.group))], [allowed]);
  // Managers can pass on only what they can do themselves.
  const grantable = (p: Permission) => admin || access.can(p) || (p === 'LEAVE_APPROVE_MENTEES' && access.can('LEAVE_APPROVE_STUDENTS'));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name, description, baseRole: base, salonId: scope,
        permissions: [...perms].filter((p) => allowed.some((a) => a.key === p)),
      };
      return isNew ? api.post<CustomRole>('/roles', body) : api.put<CustomRole>(`/roles/${initial.id}`, body);
    },
    onSuccess: (r) => {
      toast(isNew ? `${r.name} created` : `${r.name} saved`);
      qc.invalidateQueries({ queryKey: ROLES_KEY });
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const toggle = (p: Permission, on: boolean) => {
    const next = new Set(perms);
    if (on) next.add(p); else next.delete(p);
    setPerms(next);
  };

  return (
    <Modal open onClose={onClose} wide title={isNew ? 'New role' : `Edit ${initial.name}`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending || !name.trim()} onClick={() => { setError(null); save.mutate(); }}>
          {save.isPending ? 'Saving…' : isNew ? 'Create role' : 'Save'}
        </button>
      </>}>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="stack">
        <Field label="Name" htmlFor="role-name" hint={`${name.length}/60`}>
          <input id="role-name" className="input" maxLength={60} value={name} placeholder="For example Instructor" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="What this role is for (optional)" htmlFor="role-desc">
          <input id="role-desc" className="input" maxLength={300} value={description} placeholder="For example Teaches students and approves their consultations"
            onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Built on" htmlFor="role-base" hint={isNew ? BASE_HINT[base] : 'A role\'s base can\'t change. Make a new role instead.'}>
          <select id="role-base" className="select" value={base} disabled={!isNew} onChange={(e) => setBase(e.target.value as BaseRole)}>
            {(isNew ? bases : [base]).map((b) => <option key={b} value={b}>{ROLE_LABEL[b]}</option>)}
          </select>
        </Field>
        {admin && (
          <Field label="Who can use it" htmlFor="role-scope" hint={isNew ? undefined : 'This can\'t change after the role is made.'}>
            <select id="role-scope" className="select" value={scope ?? ''} disabled={!isNew}
              onChange={(e) => setScope(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Every salon</option>
              {salons.map((s) => <option key={s.salonId} value={s.salonId}>Only {s.name}</option>)}
            </select>
          </Field>
        )}
        <div>
          <p className="label" style={{ marginBottom: 6 }}>What people with this role can do</p>
          {allowed.length === 0 ? (
            <p className="small muted">There are no extra permissions for a role built on {ROLE_LABEL[base]} yet. The name still shows on their profile.</p>
          ) : groups.map((g) => (
            <fieldset key={g} className="role-group">
              <legend className="small bold">{g}</legend>
              {allowed.filter((p) => p.group === g).map((p) => (
                <label key={p.key} className="check" style={{ marginTop: 8, opacity: grantable(p.key) ? 1 : 0.55 }}>
                  <input type="checkbox" checked={perms.has(p.key)} disabled={!grantable(p.key)} onChange={(e) => toggle(p.key, e.target.checked)} />
                  <span>
                    <span className="small bold" style={{ display: 'block' }}>{p.label}</span>
                    <span className="tiny muted">{p.description}{!grantable(p.key) ? ' You can\'t give this because you don\'t have it.' : ''}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/** For the person page: the role names to show next to a built-in role. */
export function baseLabel(r: Role) {
  return ROLE_LABEL[r] ?? r;
}
