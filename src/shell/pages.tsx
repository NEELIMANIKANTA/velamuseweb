import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/*
 * Nav id -> screen. Each feature folder exports its screens from its index.ts
 * (see FEATURES.md); screens load on demand so the first page stays small.
 */
type C = LazyExoticComponent<ComponentType>;
const client = () => import('@/features/client');
const consult = () => import('@/features/consultation');
const staff = () => import('@/features/staff');
const manager = () => import('@/features/manager');
const admin = () => import('@/features/admin');
const billing = () => import('@/features/billing');
const packages = () => import('@/features/packages');
const growth = () => import('@/features/growth');
const marketing = () => import('@/features/marketing');
const market = () => import('@/features/market');

const LOADERS = new Map<C, () => Promise<unknown>>();
const pick = <M,>(load: () => Promise<M>, key: keyof M): C => {
  const page = lazy(() => load().then((m) => ({ default: m[key] as unknown as ComponentType })));
  LOADERS.set(page, load);
  return page;
};

/**
 * Download the code for these nav pages in the background (after the first page is showing), so moving between
 * tabs is instant. Skipped when the browser asks to save data.
 */
export function preloadPages(ids: string[]) {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData || /(^|-)2g$/.test(nav.connection?.effectiveType ?? '')) return () => {};
  const seen = new Set<() => Promise<unknown>>();
  const run = () => {
    for (const id of ids) {
      const load = PAGES[id] && LOADERS.get(PAGES[id]);
      if (load && !seen.has(load)) { seen.add(load); load().catch(() => {}); }
    }
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };
  const t = window.setTimeout(() => {
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 3000 });
    else run();
  }, 1200);
  return () => window.clearTimeout(t);
}

export const PAGES: Record<string, C> = {
  'client.home': pick(client, 'ClientHome'),
  'client.bookings': pick(client, 'ClientBookings'),
  'client.journey': pick(client, 'ClientJourney'),
  'client.inspiration': pick(client, 'Inspiration'),
  'consult.hub': pick(consult, 'ConsultHub'),
  'consult.productlines': pick(consult, 'ProductLines'),
  'stylist.today': pick(staff, 'StylistToday'),
  'staff.academy': pick(staff, 'StaffAcademy'),
  'staff.calendar': pick(staff, 'StaffCalendar'),
  'staff.bookings': pick(staff, 'StaffBookings'),
  'staff.services': pick(staff, 'StaffServices'),
  'staff.leave': pick(staff, 'StaffLeave'),
  'student.lessons': pick(staff, 'StudentLessons'),
  'student.practice': pick(staff, 'StudentPractice'),
  'student.services': pick(staff, 'StudentServices'),
  'staff.tracker': pick(staff, 'StaffTracker'),
  'manager.school': pick(manager, 'SchoolDashboard'),
  'floor.help': pick(staff, 'HelpTimers'),
  'floor.dashboard': pick(staff, 'FloorDashboard'),
  'student.hours': pick(staff, 'MyHours'),
  'staff.attendance': pick(staff, 'StaffAttendance'),
  'school.students': pick(staff, 'Students'),
  'school.placements': pick(staff, 'Placements'),
  'market.home': pick(market, 'Marketplace'),
  'manager.home': pick(manager, 'ManagerHome'),
  'manager.roster': pick(manager, 'Roster'),
  'manager.team': pick(manager, 'Team'),
  'manager.approvals': pick(manager, 'Approvals'),
  'manager.roles': pick(manager, 'Roles'),
  'manager.settings': pick(manager, 'SalonSettings'),
  'manager.analytics': pick(manager, 'Analytics'),
  'manager.clientview': pick(manager, 'ClientView'),
  'admin.home': pick(admin, 'AdminHome'),
  'admin.salons': pick(admin, 'Salons'),
  'admin.ai': pick(admin, 'AiSettings'),
  'admin.aiusage': pick(admin, 'AiUsage'),
  'admin.consultopts': pick(admin, 'ConsultOptions'),
  'admin.audit': pick(admin, 'AuditLog'),
  'admin.tools': pick(admin, 'Tools'),
  'admin.features': pick(admin, 'Features'),
  'admin.payments': pick(billing, 'Payments'),
  'admin.email': pick(admin, 'EmailSettings'),
  'admin.plans': pick(billing, 'Plans'),
  'billing.plan': pick(billing, 'YourPlan'),
  'billing.membership': pick(billing, 'Membership'),
  'billing.studiomemberships': pick(billing, 'StudioMemberships'),
  'admin.business': pick(billing, 'Business'),
  'content.home': pick(packages, 'HomeContent'),
  'growth.portfolio': pick(growth, 'MyPortfolioPage'),
  'growth.messages': pick(growth, 'Messages'),
  'growth.import': pick(growth, 'ImportData'),
  'growth.features': pick(growth, 'BusinessFeatures'),
  'client.pros': pick(growth, 'FindPro'),
  'marketing.home': pick(marketing, 'Marketing'),
  'admin.texting': pick(marketing, 'TextingDefaults'),
};

/** Extra routes (detail pages, flows) each feature adds under /app. */
export const loadFeatureRoutes = () =>
  Promise.all([client(), consult(), staff(), manager(), admin(), billing(), packages(), growth(), marketing(), market()]).then((mods) => mods.flatMap((m) => m.routes));
