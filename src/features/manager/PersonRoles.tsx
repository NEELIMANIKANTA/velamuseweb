import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ACCESS_KEY, useAccess } from '@/lib/access';
import { ROLE_LABEL } from '@/lib/format';
import type { Role, User } from '@/lib/types';
import { Banner, Card, useToast } from '@/components/ui';
import { BASES, ROLES_KEY, useRoleList, type BaseRole } from './Roles';
import { isAdmin } from './shared';

export interface RoleAssignment { userId: number; baseRole: BaseRole; customRoleId: number; name: string }

/** Custom roles held by everyone in a salon, for showing "Instructor" instead of "Stylist" in lists. */
export function useAssignments(salonId: number | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [...ROLES_KEY, 'assignments', salonId ?? 'none'],
    queryFn: () => api.get<RoleAssignment[]>(`/roles/assignments${salonId != null ? `?salonId=${salonId}` : ''}`),
    enabled: enabled && salonId != null,
    staleTime: 60_000,
    retry: false,
  });
}

/** On a person's page: choose their custom role (e.g. Instructor) for each built-in role they hold. */
export function CustomRoleCard({ u }: { u: User }) {
  const { user: me } = useAuth();
  const access = useAccess();
  const admin = isAdmin(me);
  const mayAssign = admin || access.can('ROLES_MANAGE');
  const bases = BASES.filter((b) => u.roles.includes(b as Role));
  // Managers can't manage other managers, so they can't change a manager's role either.
  const manageable = admin || !u.roles.includes('ROLE_MANAGER' as Role);
  const salonId = u.salonId ?? null;
  const list = useRoleList(salonId, mayAssign && bases.length > 0);
  const held = useAssignments(salonId, mayAssign && bases.length > 0);
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const assign = useMutation({
    mutationFn: ({ base, id }: { base: BaseRole; id: number | null }) =>
      api.put<RoleAssignment[]>(`/roles/assignments/${u.userId}`, { baseRole: base, customRoleId: id }),
    onSuccess: (_r, v) => {
      setError(null);
      const name = v.id ? list.data?.roles.find((r) => r.id === v.id)?.name : ROLE_LABEL[v.base];
      toast(`${u.fullName} is now ${name}`);
      qc.invalidateQueries({ queryKey: ROLES_KEY });
      qc.invalidateQueries({ queryKey: ACCESS_KEY });
    },
    onError: (e) => setError(errorText(e)),
  });

  if (!mayAssign || bases.length === 0) return null;
  const roles = (list.data?.roles ?? []).filter((r) => r.salonId == null || r.salonId === salonId);
  const current = (b: BaseRole) => held.data?.find((a) => a.userId === u.userId && a.baseRole === b)?.customRoleId ?? null;

  return (
    <Card>
      <div className="row between wrap">
        <div className="row"><KeyRound size={20} aria-hidden="true" /><p className="bold">Role</p></div>
        <Link to="/app/roles" className="btn btn-text btn-sm">Manage roles</Link>
      </div>
      <p className="small muted" style={{ marginTop: 6 }}>
        A role like School Director or Instructor decides what {u.fullName} can do. Without one, they get what the built-in role allows.
      </p>
      {error && <div style={{ marginTop: 10 }}><Banner tone="danger">{error}</Banner></div>}
      {!salonId && !admin ? null : (
        <div className="stack" style={{ marginTop: 12 }}>
          {bases.map((b) => {
            const options = roles.filter((r) => r.baseRole === b);
            const id = `custom-role-${b}`;
            return (
              <div key={b} className="field">
                <label htmlFor={id}>As {ROLE_LABEL[b].toLowerCase()}</label>
                <select id={id} className="select" value={current(b) ?? ''}
                  disabled={!manageable || list.isLoading || held.isLoading || assign.isPending}
                  onChange={(e) => assign.mutate({ base: b, id: e.target.value === '' ? null : Number(e.target.value) })}>
                  <option value="">{ROLE_LABEL[b]} (built-in)</option>
                  {options.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                {options.length === 0 && (
                  <span className="hint">No {ROLE_LABEL[b].toLowerCase()} roles yet. Make one in <Link to="/app/roles">Roles</Link>.</span>
                )}
                {!manageable && <span className="hint">Only an admin can change a manager's role.</span>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
