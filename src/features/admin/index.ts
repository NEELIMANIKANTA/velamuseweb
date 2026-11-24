import type { FeatureRoute } from '../routes';
import AdminHome from './AdminHome';
import Salons from './Salons';
import SalonEdit from './SalonEdit';
import AiSettings from './AiSettings';
import AuditLog from './AuditLog';
import Tools from './Tools';
import ConsultOptions from './ConsultOptions';
import Features from './Features';
import EmailSettings from './EmailSettings';
import AiUsage from './AiUsage';

export { AdminHome, Salons, AiSettings, AuditLog, Tools, ConsultOptions, Features, EmailSettings, AiUsage };

/** /app/salons/new adds a salon; /app/salons/:id edits one. */
export const routes: FeatureRoute[] = [{ path: 'salons/:id', Component: SalonEdit }];
