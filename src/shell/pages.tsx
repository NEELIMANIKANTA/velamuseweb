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

const pick = <M,>(load: () => Promise<M>, key: keyof M): C =>
  lazy(() => load().then((m) => ({ default: m[key] as unknown as ComponentType })));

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
  'manager.home': pick(manager, 'ManagerHome'),
  'manager.roster': pick(manager, 'Roster'),
  'manager.team': pick(manager, 'Team'),
  'manager.approvals': pick(manager, 'Approvals'),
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
};

/** Extra routes (detail pages, flows) each feature adds under /app. */
export const loadFeatureRoutes = () =>
  Promise.all([client(), consult(), staff(), manager(), admin(), billing(), packages()]).then((mods) => mods.flatMap((m) => m.routes));
