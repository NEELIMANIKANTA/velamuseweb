import type { FeatureRoute } from '../routes';
import { StudentProgress } from './tracking';
import { SchoolRules, StudentAttendance } from './school';
import { StudentProfile } from './studentProfile';

export { StaffBookings, StaffCalendar } from './bookings';
export { StylistToday } from './today';
export { StaffAcademy } from './academy';
export { StaffServices } from './services';
export { StaffLeave } from './leave';
export { StudentLessons, StudentPractice } from './student';
export { StaffTracker, StudentServices } from './tracking';
export { HelpTimers, FloorDashboard } from './floor';
export { MyHours, StaffAttendance } from './school';
export { Students } from './students';

export const routes: FeatureRoute[] = [
  { path: 'tracker/:studentId', Component: StudentProgress },
  // 'rules' comes first so it isn't read as a student id
  { path: 'attendance/rules', Component: SchoolRules },
  { path: 'attendance/:studentId', Component: StudentAttendance },
  { path: 'students/:studentId', Component: StudentProfile },
];
