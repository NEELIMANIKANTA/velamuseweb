// What the signed-in person may do (GET /roles/me): permissions from their custom role (e.g. "Instructor"),
// or their built-in role's defaults. The server checks every permission; this only hides what they can't use.
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { actingRoles, useAuth } from './auth';
import { ROLE_LABEL } from './format';
import type { Role } from './types';

export type Permission =
  | 'LEAVE_VIEW' | 'LEAVE_APPROVE_STAFF' | 'LEAVE_APPROVE_STUDENTS' | 'LEAVE_APPROVE_MENTEES'
  | 'MENTORS_ASSIGN' | 'CONSULT_APPROVE' | 'LESSONS_MANAGE' | 'PRACTICE_GRADE' | 'FLOOR_HELP' | 'ATTENDANCE_CONFIRM' | 'MESSAGES_SEND' | 'MARKETING_MANAGE'
  | 'STUDENTS_MANAGE' | 'TEAM_MANAGE' | 'ROLES_MANAGE' | 'ANALYTICS_VIEW' | 'SALON_SETTINGS' | 'CONTENT_MANAGE' | 'MEMBERSHIPS_MANAGE' | 'PLACEMENTS_MANAGE';

export interface CustomRoleRef { id: number; name: string }

/** One entry of the Switch role list: a built-in role, or (customRoleId set) one of the business's named roles. */
export interface ViewRole { role: Role; customRoleId: number | null; name: string | null }
export interface ViewChoice extends ViewRole { label: string; current: boolean }

export interface MyAccess {
  permissions: Permission[];
  customRoles: Partial<Record<Role, CustomRoleRef>>;
  /** Admins only: every way they can look at the app, and the one they are using now. */
  viewRoles?: ViewRole[];
  viewing?: ViewRole;
}

const MANAGER: Permission[] = ['LEAVE_VIEW', 'LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS', 'MENTORS_ASSIGN', 'CONSULT_APPROVE',
  'LESSONS_MANAGE', 'PRACTICE_GRADE', 'FLOOR_HELP', 'ATTENDANCE_CONFIRM', 'MESSAGES_SEND', 'MARKETING_MANAGE',
  'STUDENTS_MANAGE', 'TEAM_MANAGE', 'ROLES_MANAGE', 'ANALYTICS_VIEW', 'SALON_SETTINGS', 'CONTENT_MANAGE', 'MEMBERSHIPS_MANAGE'];
const STYLIST: Permission[] = ['LEAVE_VIEW', 'LEAVE_APPROVE_MENTEES', 'CONSULT_APPROVE', 'LESSONS_MANAGE', 'PRACTICE_GRADE'];

/** Built-in defaults (same as the server), used until /roles/me answers so menus don't flicker. */
export function defaultPermissions(roles: Role[]): Set<Permission> {
  const out = new Set<Permission>();
  if (roles.includes('ROLE_MANAGER')) MANAGER.forEach((p) => out.add(p));
  if (roles.includes('ROLE_STYLIST')) STYLIST.forEach((p) => out.add(p));
  return out;
}

export const ACCESS_KEY = ['roles', 'me'] as const;

export function useAccess() {
  const { user } = useAuth();
  const acting = actingRoles(user);
  const admin = acting.includes('ROLE_ADMIN');
  const staff = !!user && user.roles.some((r) => r !== 'ROLE_CLIENT');
  const q = useQuery({
    queryKey: [...ACCESS_KEY, user?.userId, user?.roles.join(','), user?.activeRole],
    queryFn: () => api.get<MyAccess>('/roles/me'),
    enabled: staff,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const set = q.data ? new Set(q.data.permissions) : defaultPermissions(acting);
  const can = (p: Permission) => admin || set.has(p);
  const roleName = (r: Role) => q.data?.customRoles?.[r]?.name ?? ROLE_LABEL[r] ?? r;
  // The Switch role list. Admins get one entry per built-in role plus one per named role of their business.
  const serverViews = q.data?.viewRoles;
  const viewingId = q.data?.viewing?.customRoleId ?? null;
  const views: ViewChoice[] = serverViews
    ? serverViews.map((v) => ({ ...v, label: v.name ?? ROLE_LABEL[v.role] ?? v.role, current: v.role === user?.activeRole && (v.customRoleId ?? null) === viewingId }))
    : (user?.roles ?? []).map((r) => ({ role: r, customRoleId: null, name: null, label: roleName(r), current: r === user?.activeRole }));
  return {
    views,
    loaded: !staff || !!q.data || q.isError,
    can,
    canAny: (list: Permission[]) => list.some(can),
    /** "Instructor" when the person has that custom role for this built-in role, otherwise "Stylist". */
    roleName,
    customRoles: q.data?.customRoles ?? {},
  };
}
