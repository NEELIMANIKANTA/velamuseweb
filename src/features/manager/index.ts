import type { FeatureRoute } from '../routes';
import ManagerHome from './ManagerHome';
import Roster from './Roster';
import Team from './Team';
import Person from './Person';
import Approvals from './Approvals';
import SalonSettings from './SalonSettings';
import Analytics from './Analytics';
import ClientView from './ClientView';
import Roles from './Roles';
import SchoolDashboard from './SchoolDashboard';

export { ManagerHome, Roster, Team, Approvals, SalonSettings, Analytics, ClientView, Roles, SchoolDashboard };

export const routes: FeatureRoute[] = [
  { path: 'team/:userId', Component: Person },
  // Admins reach the same person page from "Users".
  { path: 'users/:userId', Component: Person },
];
