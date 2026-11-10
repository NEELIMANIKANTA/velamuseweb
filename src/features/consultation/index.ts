import type { FeatureRoute } from '../routes';
import Hub from './Hub';
import ConsultIntake from './Intake';
import ConsultFlow from './Flow';
import ConsultRecord from './Record';
import ConsultReview from './Review';

/** Stylist "Clients", student "Consult" and manager "Consultations" tab. */
export const ConsultHub = Hub;

export const routes: FeatureRoute[] = [
  { path: 'consult/new', Component: ConsultIntake },
  { path: 'consult/:id', Component: ConsultRecord },
  { path: 'consult/:id/edit', Component: ConsultFlow },
  { path: 'consult/:id/review', Component: ConsultReview },
];
