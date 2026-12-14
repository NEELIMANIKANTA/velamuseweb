import type { FeatureRoute } from '../routes';
import { StudentProgress } from './tracking';

export { StaffBookings, StaffCalendar } from './bookings';
export { StylistToday } from './today';
export { StaffAcademy } from './academy';
export { StaffServices } from './services';
export { StaffLeave } from './leave';
export { StudentLessons, StudentPractice } from './student';
export { StaffTracker, StudentServices } from './tracking';

export const routes: FeatureRoute[] = [{ path: 'tracker/:studentId', Component: StudentProgress }];
