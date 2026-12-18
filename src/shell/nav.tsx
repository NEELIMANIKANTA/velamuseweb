import type { LucideIcon } from 'lucide-react';
import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, Cog, FileClock, GraduationCap, Home, LayoutDashboard, ListChecks,
  Plane, Scissors, ShieldCheck, Sparkles, Store, Sun, User as UserIcon, Users, Video, Wrench, Armchair, Eye, Building2, Bot, ListTree,
  CreditCard, Gauge, Mail, BadgeDollarSign, BadgePercent, Package, ToggleRight, TrendingUp, GalleryHorizontalEnd, Images, KeyRound, School, LifeBuoy, AlarmClock, Clock,
  Search, GalleryVerticalEnd, Megaphone, FileUp, Send, MessageSquare, Handshake, ShoppingBag,
} from 'lucide-react';
import type { Role } from '@/lib/types';
import type { Permission } from '@/lib/access';
import type { Features } from '@/lib/features';

/** One place in the app. `primary` items appear in the phone's bottom bar (max 4 + Profile). */
export interface NavItem {
  id: string;
  path: string; // under /app
  label: string;
  icon: LucideIcon;
  primary?: boolean;
  /** Shown only to people whose role has at least one of these permissions (admins see everything). */
  perm?: Permission[];
  /** Student and academy places: hidden at a salon (not a school) that has no students. */
  students?: boolean;
  /** Also shown, without the permission, to a stylist mentoring a placed student. */
  orMentor?: boolean;
  /** Hidden when this feature switch is off for the person's business (admins always see it). */
  feature?: 'marketing';
}

const marketing: NavItem = { id: 'marketing.home', path: 'marketing', label: 'Marketing', icon: Send, perm: ['MARKETING_MANAGE'], feature: 'marketing' };

/** Placements at partner salons: the school places students, the salon accepts them; mentors see their placed students. */
const placements: NavItem = { id: 'school.placements', path: 'placements', label: 'Placements', icon: Handshake, perm: ['PLACEMENTS_MANAGE'], orMentor: true };

/** The lesson marketplace: courses from Vela Muse and approved educators, services, teaching and selling. */
const marketplace: NavItem = { id: 'market.home', path: 'marketplace', label: 'Marketplace', icon: ShoppingBag };

const APPROVALS: Permission[] = ['LEAVE_APPROVE_STAFF', 'LEAVE_APPROVE_STUDENTS', 'MENTORS_ASSIGN', 'CONSULT_APPROVE'];

const profile: NavItem = { id: 'profile', path: 'profile', label: 'Profile', icon: UserIcon, primary: true };

/** Same areas as the mobile app, per role. */
export const NAV: Record<Role, NavItem[]> = {
  ROLE_CLIENT: [
    { id: 'client.home', path: 'home', label: 'Home', icon: Home, primary: true },
    { id: 'client.bookings', path: 'bookings', label: 'Bookings', icon: CalendarDays, primary: true },
    { id: 'client.journey', path: 'journey', label: 'Journey', icon: Sparkles, primary: true },
    { id: 'client.inspiration', path: 'inspiration', label: 'Inspiration', icon: Images },
    { id: 'client.pros', path: 'find', label: 'Find a stylist', icon: Search },
    { id: 'billing.membership', path: 'membership', label: 'Membership', icon: BadgePercent },
    profile,
  ],
  ROLE_STUDENT: [
    { id: 'student.lessons', path: 'lessons', label: 'Lessons', icon: BookOpen, primary: true },
    { id: 'student.practice', path: 'practice', label: 'Practice', icon: Video, primary: true },
    marketplace,
    { id: 'student.services', path: 'my-services', label: 'My services', icon: Scissors },
    { id: 'student.hours', path: 'hours', label: 'My hours', icon: Clock, primary: true },
    { id: 'floor.help', path: 'help', label: 'Help & timers', icon: LifeBuoy },
    { id: 'consult.hub', path: 'consult', label: 'Consult', icon: Sparkles, primary: true },
    { id: 'staff.leave', path: 'leave', label: 'My leave', icon: Plane },
    { id: 'growth.portfolio', path: 'portfolio', label: 'My portfolio', icon: GalleryVerticalEnd },
    profile,
  ],
  ROLE_STYLIST: [
    { id: 'stylist.today', path: 'today', label: 'Today', icon: Sun, primary: true },
    { id: 'consult.hub', path: 'consult', label: 'Clients', icon: Users, primary: true },
    { id: 'staff.academy', path: 'academy', label: 'Academy', icon: GraduationCap, primary: true, students: true },
    { id: 'staff.tracker', path: 'tracker', label: 'Student tracker', icon: ListChecks, students: true, perm: ['PRACTICE_GRADE', 'LESSONS_MANAGE'] },
    marketplace,
    { id: 'floor.dashboard', path: 'floor', label: 'Floor', icon: AlarmClock, perm: ['FLOOR_HELP'] },
    { id: 'staff.attendance', path: 'attendance', label: 'Attendance & hours', icon: Clock, students: true, perm: ['ATTENDANCE_CONFIRM'] },
    { id: 'school.students', path: 'students', label: 'Students', icon: GraduationCap, students: true, perm: ['ATTENDANCE_CONFIRM', 'PRACTICE_GRADE', 'STUDENTS_MANAGE'] },
    // Only instructors whose role may assign mentors (off by default).
    { id: 'manager.approvals', path: 'approvals', label: 'Student mentors', icon: ClipboardCheck, students: true, perm: ['MENTORS_ASSIGN'] },
    placements,
    { id: 'floor.help', path: 'help', label: 'Help & timers', icon: LifeBuoy },
    { id: 'staff.calendar', path: 'calendar', label: 'My calendar', icon: CalendarDays },
    { id: 'staff.services', path: 'services', label: 'My services', icon: Scissors },
    { id: 'staff.leave', path: 'leave', label: 'Leave', icon: Plane },
    { id: 'growth.portfolio', path: 'portfolio', label: 'My portfolio', icon: GalleryVerticalEnd },
    { id: 'growth.messages', path: 'messages', label: 'Announcements', icon: Megaphone, perm: ['MESSAGES_SEND'] },
    marketing,
    { id: 'billing.plan', path: 'plan', label: 'Your plan', icon: CreditCard },
    profile,
  ],
  ROLE_MANAGER: [
    { id: 'manager.home', path: 'salon', label: 'Salon', icon: Store, primary: true },
    { id: 'staff.bookings', path: 'bookings', label: 'Bookings', icon: CalendarDays, primary: true },
    { id: 'staff.academy', path: 'academy', label: 'Academy', icon: GraduationCap, primary: true, students: true },
    { id: 'manager.analytics', path: 'analytics', label: 'Analytics', icon: BarChart3, primary: true, perm: ['ANALYTICS_VIEW'] },
    marketplace,
    { id: 'manager.school', path: 'school', label: 'School dashboard', icon: School, perm: ['ANALYTICS_VIEW'], students: true },
    { id: 'school.students', path: 'students', label: 'Students', icon: GraduationCap, students: true },
    { id: 'staff.tracker', path: 'tracker', label: 'Student tracker', icon: ListChecks, students: true },
    { id: 'staff.attendance', path: 'attendance', label: 'Attendance & hours', icon: Clock, students: true, perm: ['ATTENDANCE_CONFIRM', 'ANALYTICS_VIEW'] },
    placements,
    { id: 'floor.dashboard', path: 'floor', label: 'Floor', icon: AlarmClock, perm: ['FLOOR_HELP'] },
    { id: 'manager.roster', path: 'roster', label: 'Roster', icon: Armchair },
    { id: 'manager.team', path: 'team', label: 'Team', icon: Users },
    { id: 'growth.messages', path: 'messages', label: 'Announcements', icon: Megaphone, perm: ['MESSAGES_SEND'] },
    marketing,
    { id: 'growth.import', path: 'import', label: 'Import', icon: FileUp, perm: ['TEAM_MANAGE'] },
    { id: 'manager.roles', path: 'roles', label: 'Roles', icon: KeyRound, perm: ['ROLES_MANAGE'] },
    { id: 'manager.approvals', path: 'approvals', label: 'Approvals', icon: ClipboardCheck, perm: APPROVALS },
    { id: 'consult.hub', path: 'consult', label: 'Consultations', icon: Sparkles },
    { id: 'staff.services', path: 'services', label: 'Services', icon: Scissors },
    { id: 'consult.productlines', path: 'product-lines', label: 'Product lines', icon: Package },
    { id: 'manager.settings', path: 'hours', label: 'Hours & chairs', icon: Cog, perm: ['SALON_SETTINGS'] },
    { id: 'growth.features', path: 'business-features', label: 'Features', icon: ToggleRight, perm: ['SALON_SETTINGS'] },
    { id: 'growth.portfolio', path: 'portfolio', label: 'My portfolio', icon: GalleryVerticalEnd },
    { id: 'manager.clientview', path: 'client-view', label: 'Client view', icon: Eye },
    { id: 'billing.studiomemberships', path: 'memberships', label: 'Memberships', icon: BadgePercent, perm: ['MEMBERSHIPS_MANAGE'] },
    { id: 'content.home', path: 'home-content', label: 'Home & packages', icon: GalleryHorizontalEnd, perm: ['CONTENT_MANAGE'] },
    { id: 'billing.plan', path: 'plan', label: 'Your plan', icon: CreditCard },
    profile,
  ],
  ROLE_ADMIN: [
    { id: 'admin.home', path: 'platform', label: 'Platform', icon: LayoutDashboard, primary: true },
    { id: 'admin.features', path: 'features', label: 'Features', icon: ToggleRight },
    { id: 'manager.team', path: 'users', label: 'Users', icon: Users, primary: true },
    { id: 'school.students', path: 'students', label: 'Students', icon: GraduationCap },
    { id: 'manager.school', path: 'school', label: 'School dashboard', icon: School },
    { id: 'staff.tracker', path: 'tracker', label: 'Student tracker', icon: ListChecks },
    { id: 'staff.attendance', path: 'attendance', label: 'Attendance & hours', icon: Clock },
    placements,
    { id: 'manager.roles', path: 'roles', label: 'Roles', icon: KeyRound },
    { id: 'manager.analytics', path: 'analytics', label: 'Analytics', icon: BarChart3, primary: true },
    { id: 'admin.salons', path: 'salons', label: 'Salons', icon: Building2 },
    { id: 'staff.bookings', path: 'bookings', label: 'Bookings', icon: CalendarDays },
    { id: 'manager.approvals', path: 'approvals', label: 'Leave & approvals', icon: ListChecks },
    { id: 'staff.services', path: 'services', label: 'Services', icon: Scissors },
    { id: 'manager.settings', path: 'hours', label: 'Hours & chairs', icon: Cog },
    { id: 'staff.academy', path: 'academy', label: 'Academy', icon: GraduationCap },
    marketplace,
    { id: 'admin.ai', path: 'ai', label: 'AI settings', icon: Bot },
    { id: 'admin.aiusage', path: 'ai-usage', label: 'AI usage', icon: Gauge },
    { id: 'admin.consultopts', path: 'consult-options', label: 'Consultation questions', icon: ListTree },
    { id: 'consult.productlines', path: 'product-lines', label: 'Product lines', icon: Package },
    marketing,
    { id: 'admin.business', path: 'business', label: 'Business', icon: TrendingUp },
    { id: 'admin.payments', path: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'admin.email', path: 'email', label: 'Email', icon: Mail },
    { id: 'admin.texting', path: 'texting', label: 'Text & WhatsApp', icon: MessageSquare },
    { id: 'admin.plans', path: 'plans', label: 'Plans & subscriptions', icon: BadgeDollarSign },
    { id: 'content.home', path: 'home-content', label: 'Home & packages', icon: GalleryHorizontalEnd },
    { id: 'admin.audit', path: 'audit', label: 'Audit log', icon: FileClock },
    { id: 'admin.tools', path: 'tools', label: 'More tools', icon: Wrench },
    { id: 'manager.clientview', path: 'client-view', label: 'Client view', icon: Eye },
    profile,
  ],
};

export const ROLE_ICON: Record<Role, LucideIcon> = {
  ROLE_CLIENT: UserIcon,
  ROLE_STUDENT: GraduationCap,
  ROLE_STYLIST: Scissors,
  ROLE_MANAGER: Store,
  ROLE_ADMIN: ShieldCheck,
};

export function navFor(role: Role | undefined): NavItem[] {
  return NAV[role ?? 'ROLE_CLIENT'] ?? NAV.ROLE_CLIENT;
}

/** The nav for this role, without places the person's custom role doesn't allow. */
export function visibleNav(role: Role | undefined, canAny: (p: Permission[]) => boolean, students = true, features?: Partial<Features>, mentoring = false): NavItem[] {
  return navFor(role).filter((n) => (!n.perm || canAny(n.perm) || (n.orMentor && mentoring)) && (students || !n.students || role === 'ROLE_ADMIN')
    && (!n.feature || role === 'ROLE_ADMIN' || features?.[n.feature] !== false));
}

export function homePath(role: Role | undefined): string {
  return '/app/' + navFor(role)[0].path;
}
