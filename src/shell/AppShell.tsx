import { Suspense, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, LifeBuoy, LogOut, Repeat } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { api, setPaymentRequiredHandler } from '@/lib/api';
import { ACCESS_KEY, useAccess } from '@/lib/access';
import { useFeatures, useStudentFeatures } from '@/lib/features';
import type { Role } from '@/lib/types';
import { Avatar, Modal, Spinner, useToast } from '@/components/ui';
import { navFor, homePath, visibleNav, ROLE_ICON } from './nav';
import { PAGES, preloadPages } from './pages';
import { FeatureRouter } from './FeatureRouter';
import ProfilePage from '@/pages/Profile';
import { BrandMark } from '@/components/BrandMark';
import NotificationsPage from '@/pages/Notifications';
import { InviteBanner, SchoolPicker } from '@/lib/schools';
import { usePlacementSummary } from '@/features/staff/placements';

export function useUnread() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['unread'],
    queryFn: () => api.get<{ unread: number }>('/notifications/unread-count').then((r) => r.unread),
    enabled: !!user,
    refetchInterval: 60_000,
  });
}

/** Signed-in layout: dark sidebar on desktop, floating tab bar on phones, bell in the top bar. */
export default function AppShell() {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();
  const unread = useUnread().data ?? 0;
  const [switching, setSwitching] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const student = user?.activeRole === 'ROLE_STUDENT';
  const access = useAccess();
  const students = useStudentFeatures(user?.salonId);
  const features = useFeatures(user?.activeRole === 'ROLE_ADMIN' ? null : user?.salonId);
  // a stylist mentoring a placed student sees Placements without the permission
  const mentoring = (usePlacementSummary(user?.activeRole === 'ROLE_STYLIST').data?.mentoring ?? 0) > 0;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  // Once the first page shows, fetch the code for this role's other tabs so switching tabs is instant.
  const role = user?.activeRole;
  useEffect(() => (role ? preloadPages(navFor(role).map((n) => n.id)) : undefined), [role]);

  // HTTP 402 anywhere: plans are required and this person's plan doesn't cover it. Show the server's words with a way to Your plan.
  useEffect(() => {
    setPaymentRequiredHandler((message) => {
      qc.invalidateQueries({ queryKey: ['billing', 'me'] });
      toast(message, true, { label: student ? 'See details' : 'See plans', onClick: () => navigate('/app/plan') });
    });
    return () => setPaymentRequiredHandler(null);
  }, [qc, toast, navigate, student]);

  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  const nav = visibleNav(user.activeRole, access.canAny, students, features, mentoring);
  const current = nav.find((n) => loc.pathname === `/app/${n.path}` || loc.pathname.startsWith(`/app/${n.path}/`));
  const primary = nav.filter((n) => n.primary);
  const bell = (
    <button className="icon-btn" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => navigate('/app/notifications')}>
      <Bell size={20} />
      {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
    </button>
  );

  return (
    <div className="shell">
      <aside className="side" aria-label="Main navigation">
        <NavLink to={homePath(user.activeRole)} className="brand">
          <img src="/emblem-sm.png" alt="" width={36} height={36} decoding="async" />
          <span>VELA MUSE</span>
        </NavLink>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.id + n.path} to={`/app/${n.path}`} className={({ isActive }) => `nav ${isActive ? 'active' : ''}`}>
              <n.icon size={19} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <button className="who" style={{ border: 0, cursor: user.roles.length > 1 ? 'pointer' : 'default', textAlign: 'left' }} onClick={() => user.roles.length > 1 && setSwitching(true)}>
          <Avatar name={user.fullName} url={user.avatarUrl} size={36} />
          <span className="grow">
            <span className="name ellipsis" style={{ display: 'block' }}>{user.fullName}</span>
            {(user.activeRole !== 'ROLE_CLIENT' || user.roles.length > 1) && <span className="role">{access.roleName(user.activeRole)}</span>}
          </span>
          {user.roles.length > 1 && <ChevronDown size={16} color="#CDBFAE" />}
        </button>
        <button className="nav btn-text" style={{ color: '#CDBFAE', justifyContent: 'flex-start', display: 'flex', gap: 12, padding: '11px 12px', border: 0, background: 'none', cursor: 'pointer', fontWeight: 700 }} onClick={logout}>
          <LogOut size={18} /> Sign out
        </button>
      </aside>

      <div className="main">
        <div className="topbar">
          <div className="mobile-brand">
            <BrandMark size={30} />
          </div>
          <span className="title grow ellipsis">{current?.label ?? (loc.pathname.endsWith('notifications') ? 'Notifications' : '')}</span>
          <SchoolPicker />
          {user.roles.length > 1 && (
            <button className="btn btn-ghost btn-sm" onClick={() => setSwitching(true)} aria-label="Switch role">
              <Repeat size={16} />
              <span className="hide-sm">{access.roleName(user.activeRole)}</span>
            </button>
          )}
          {(user.activeRole === 'ROLE_STUDENT' || user.activeRole === 'ROLE_STYLIST') && loc.pathname !== '/app/help' && (
            <button className="icon-btn" aria-label="Ask for help" title="Ask for help" onClick={() => navigate('/app/help')}>
              <LifeBuoy size={20} />
            </button>
          )}
          {bell}
        </div>
        <main className="content" id="main">
          <InviteBanner />
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route index element={<Navigate to={homePath(user.activeRole)} replace />} />
              {nav.map((n) => {
                const Page = PAGES[n.id];
                return n.id === 'profile' ? null : <Route key={n.path} path={n.path} element={Page ? <Page /> : null} />;
              })}
              <Route path="profile" element={<ProfilePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="*" element={<FeatureRouter />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Tabs">
        {primary.map((n) => (
          <NavLink key={n.id + n.path} to={`/app/${n.path}`} className={({ isActive }) => (isActive ? 'active' : '')}>
            <n.icon size={20} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>

      <RoleSwitcher open={switching} onClose={() => setSwitching(false)} />
    </div>
  );
}

export function RoleSwitcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, switchRole } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const access = useAccess();
  const qc = useQueryClient();
  if (!user) return null;
  return (
    <Modal open={open} onClose={onClose} title="Switch role">
      <p className="muted">You have more than one role. Choose how you want to use Vela Muse now.</p>
      <div className="stack" style={{ marginTop: 16 }}>
        {access.views.map((v) => {
          const r: Role = v.role;
          const key = `${v.role}:${v.customRoleId ?? ''}`;
          const Icon = ROLE_ICON[r];
          const active = v.current;
          return (
            <button
              key={key}
              className={`card ${active ? '' : 'link'}`}
              style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: active ? 'default' : 'pointer', borderColor: active ? 'var(--champagne)' : undefined }}
              disabled={!!busy || active}
              onClick={async () => {
                setBusy(key);
                try {
                  const u = await switchRole(r, v.customRoleId);
                  // What this person may see has changed: ask again for what the last role loaded, a moment
                  // later, once the page it was on has gone (its requests would be refused for the new role).
                  qc.removeQueries({ queryKey: ACCESS_KEY });
                  onClose();
                  navigate(homePath(u.activeRole));
                  setTimeout(() => void qc.invalidateQueries(), 400);
                  toast(`Now using Vela Muse as ${v.label}`);
                } catch (e) {
                  toast((e as Error).message, true);
                } finally {
                  setBusy(null);
                }
              }}
            >
              <span className="avatar"><Icon size={18} /></span>
              <span className="grow bold">{v.label}</span>
              {active ? <span className="pill ok">Current</span> : busy === key ? <span className="spinner" style={{ width: 18, height: 18 }} /> : null}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
