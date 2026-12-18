import { useState } from 'react';
import { useAssignments, type RoleAssignment } from './PersonRoles';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, MailPlus, MapPinOff, Phone, Search, Store, UserPlus, Users, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { User } from '@/lib/types';
import { Avatar, Card, Confirm, Empty, ErrorState, PageHeader, Pill, Spinner, useToast } from '@/components/ui';
import { isAdmin, isManager, licenseLabel, type UserPage } from './shared';
import { PersonModal } from './personForm';
import { InviteModal, OtherSchoolsCard } from './otherSchools';

const ROLE_SHORT: Record<string, string> = {
  ROLE_ADMIN: 'Admin', ROLE_MANAGER: 'Manager', ROLE_STYLIST: 'Stylist', ROLE_STUDENT: 'Student', ROLE_CLIENT: 'Client',
};
const ADMIN_FILTERS = [
  { key: 'ALL', label: 'All roles' }, { key: 'ROLE_CLIENT', label: 'Clients' }, { key: 'ROLE_ADMIN', label: 'Admins' },
  { key: 'ROLE_STYLIST', label: 'Stylists' }, { key: 'ROLE_STUDENT', label: 'Students' }, { key: 'ROLE_MANAGER', label: 'Managers' },
];
const MANAGER_FILTERS = [
  { key: 'ALL', label: 'Salon staff' }, { key: 'ROLE_STYLIST', label: 'Stylists' }, { key: 'ROLE_STUDENT', label: 'Students / apprentices' }, { key: 'ROLE_CLIENT', label: 'Clients' },
];

function usersUrl(page: number, size: number, search: string, role: string) {
  const p = new URLSearchParams({ page: String(page), size: String(size) });
  if (search.trim()) p.set('search', search.trim());
  if (role !== 'ALL') p.set('role', role);
  return `/users?${p}`;
}

/** Team (manager: their salon) / Users (admin: everyone): search, role filters, add, turn accounts on/off. */
export default function Team() {
  const { user: me } = useAuth();
  // Custom role names (e.g. Instructor) for the manager's salon.
  const held = useAssignments(me?.activeRole === 'ROLE_ADMIN' ? null : me?.salonId).data ?? [];
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const manager = isManager(me);
  const filters = manager ? MANAGER_FILTERS : ADMIN_FILTERS;
  const [role, setRole] = useState('ALL');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [toggling, setToggling] = useState<User | null>(null);

  const list = useQuery({
    queryKey: ['manager', 'users', page, size, search, role],
    queryFn: () => api.get<UserPage>(usersUrl(page, size, search, role)),
    placeholderData: keepPreviousData,
  });
  const counts = useQueries({
    queries: filters.map((f) => ({
      queryKey: ['manager', 'users', 'count', f.key],
      queryFn: () => api.get<UserPage>(usersUrl(0, 1, '', f.key)).then((p) => p.totalElements).catch(() => null),
      staleTime: 30_000,
    })),
  });

  const toggle = useMutation({
    mutationFn: (u: User) => api.patch<User>(`/users/${u.userId}/toggle-status`),
    onSuccess: (u) => {
      toast(`${u.fullName} is now ${u.active ? 'active' : 'turned off'}`);
      setToggling(null);
      qc.invalidateQueries({ queryKey: ['manager', 'users'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  // Managers never see admin accounts, and only people at their own salon.
  const users = (list.data?.users ?? []).filter((u) => {
    // Accounts their owners deleted stay only as anonymous placeholders; nobody needs to manage them.
    if (u.email?.endsWith('@deleted.invalid')) return false;
    if (!manager) return true;
    if (u.roles.includes('ROLE_ADMIN') || u.activeRole === 'ROLE_ADMIN') return false;
    if (me?.salonId != null && u.salonId != null) return u.salonId === me.salonId;
    return true;
  });
  const total = list.data?.totalElements ?? 0;
  const totalPages = Math.max(1, list.data?.totalPages ?? 1);
  const start = total === 0 ? 0 : page * size + 1;
  const end = Math.min((page + 1) * size, total);
  const filtered = search !== '' || role !== 'ALL';

  function submitSearch(v: string) {
    setSearch(v.trim());
    setPage(0);
  }

  return (
    <>
      <PageHeader eyebrow={manager ? me?.salonName ?? undefined : 'All salons'} title={isAdmin(me) ? 'Users' : 'Team'}
        sub="Browse the team, give people roles, and manage salon staff."
        actions={<>
          {!isAdmin(me) && <button className="btn btn-ghost" onClick={() => setInviting(true)}><MailPlus size={18} /> Invite existing account</button>}
          <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={18} /> Add person</button>
        </>} />

      <form className="row" role="search" style={{ marginBottom: 12 }} onSubmit={(e) => { e.preventDefault(); submitSearch(typed); }}>
        <div className="grow" style={{ position: 'relative' }}>
          <Search size={18} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 14, color: 'var(--soft)' }} />
          <input className="input" type="search" aria-label="Search people" placeholder="Search by full name, email, or phone"
            style={{ paddingLeft: 42 }} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </div>
        {typed && (
          <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => { setTyped(''); submitSearch(''); }}><X size={18} /></button>
        )}
        <button type="submit" className="btn btn-ghost">Search</button>
      </form>

      <div className="scroll-x" role="group" aria-label="Filter by role" style={{ marginBottom: 16 }}>
        {filters.map((f, i) => (
          <button key={f.key} type="button" className="chip" style={{ flex: '0 0 auto' }} aria-pressed={role === f.key}
            onClick={() => { setRole(f.key); setPage(0); }}>
            {f.label}
            {counts[i]?.data != null && <span className="tiny" style={{ opacity: 0.8 }}>{counts[i].data}</span>}
          </button>
        ))}
      </div>

      {total > 10 && (
        <div className="row between wrap" style={{ marginBottom: 12 }}>
          <p className="small muted">Showing {start}–{end} of {total} · page {page + 1} of {totalPages}</p>
          <label className="row small" style={{ gap: 8 }}>
            Per page
            <select className="select" style={{ width: 'auto', minHeight: 38 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>
              {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
      )}

      {list.isLoading ? (
        <Spinner />
      ) : list.error && !list.data ? (
        <ErrorState error={errorText(list.error)} onRetry={() => list.refetch()} />
      ) : users.length === 0 ? (
        <Empty icon={<Users size={40} />} title="No people found"
          message={filtered ? 'No one matches your search and filter.' : 'Get started by adding your first team member.'}
          action={filtered ? (
            <button className="btn btn-ghost btn-sm" onClick={() => { setTyped(''); setSearch(''); setRole('ALL'); setPage(0); }}>Clear filters</button>
          ) : undefined} />
      ) : (
        <div className="grid-2" style={{ opacity: list.isFetching && list.isPlaceholderData ? 0.6 : 1 }}>
          {users.map((u) => (
            <UserCard key={u.userId} u={u} me={me} held={held} onOpen={() => navigate(`/app/team/${u.userId}`)} onToggle={() => setToggling(u)} />
          ))}
        </div>
      )}

      {total > 10 && (
        <div className="row center" style={{ marginTop: 18 }}>
          <button className="btn btn-ghost btn-sm" disabled={!list.data?.hasPrevious} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
          <span className="small muted">Page {page + 1} of {totalPages}</span>
          <button className="btn btn-ghost btn-sm" disabled={!list.data?.hasNext} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {!isAdmin(me) && <OtherSchoolsCard />}

      <PersonModal open={adding} onClose={() => setAdding(false)} />
      {inviting && <InviteModal open onClose={() => setInviting(false)} />}
      <Confirm open={!!toggling} onClose={() => setToggling(null)} danger={toggling?.active}
        title={toggling?.active ? 'Turn this account off?' : 'Turn this account on?'}
        confirm={toggling?.active ? 'Turn off' : 'Turn on'} busy={toggle.isPending}
        onConfirm={() => toggling && toggle.mutate(toggling)}
        message={toggling && `Are you sure you want to ${toggling.active ? 'deactivate' : 'activate'} the account for ${toggling.fullName} (${toggling.email})?`} />
    </>
  );
}

function UserCard({ u, me, held, onOpen, onToggle }: { u: User; me: User | null; held: RoleAssignment[]; onOpen: () => void; onToggle: () => void }) {
  const customName = (r: string) => held.find((h) => h.userId === u.userId && h.baseRole === r)?.name;
  const self = u.userId === me?.userId;
  const onlyClient = u.roles.length === 1 && u.roles[0] === 'ROLE_CLIENT';
  const [licText, licTone] = licenseLabel(u.licenseStatus);
  return (
    <Card onClick={onOpen} className="mgr-user">
      <div className="row">
        <Avatar name={u.fullName} url={u.avatarUrl} size={44} />
        <div className="grow">
          <p className="bold ellipsis">{u.fullName} {self && <Pill tone="dark">You</Pill>}</p>
          <p className="small muted ellipsis">{u.email}</p>
        </div>
        <button className={`pill ${u.active === false ? 'danger' : 'ok'}`} style={{ border: 0, cursor: 'pointer' }}
          aria-label={`${u.active === false ? 'Inactive' : 'Active'}. ${u.active === false ? 'Turn on' : 'Turn off'} ${u.fullName}'s account`}
          onClick={(e) => { e.stopPropagation(); onToggle(); }}
          onKeyDown={(e) => e.stopPropagation()}>
          {u.active === false ? 'Inactive' : 'Active'}
        </button>
      </div>
      <div className="meta">
        <span><Phone size={13} aria-hidden="true" /> {u.phone ? `${u.countryCode ?? '+1'} ${u.phone}` : 'No phone'}</span>
        <span style={!u.salonName && !onlyClient ? { color: 'var(--warn-text)' } : undefined}>
          {u.salonName ? <Store size={13} aria-hidden="true" /> : onlyClient ? <Globe size={13} aria-hidden="true" /> : <MapPinOff size={13} aria-hidden="true" />}
          <span className="ellipsis">{u.salonName ?? (onlyClient ? 'Client (all salons)' : 'Unassigned salon')}</span>
        </span>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        {u.roles.map((r) => <Pill key={r} tone={r === 'ROLE_ADMIN' ? 'dark' : r === 'ROLE_MANAGER' ? 'warn' : r === 'ROLE_STUDENT' ? 'info' : 'neutral'}>{customName(r) ?? ROLE_SHORT[r] ?? r}</Pill>)}
        {u.needsApproval && u.roles.includes('ROLE_STYLIST') && <Pill tone="warn">Needs approval</Pill>}
        {u.roles.includes('ROLE_STYLIST') && <Pill tone={licTone}>{licText}</Pill>}
      </div>
    </Card>
  );
}
