import type { FeatureRoute } from '../routes';
import Hub from './Hub';
import ConsultIntake from './Intake';
import ConsultFlow from './Flow';
import ConsultRecord from './Record';
import ConsultReview from './Review';
import ProductLinesPage from './ProductLinesPage';
import ConsultSummaryPage from './Summary';

/** Stylist "Clients", student "Consult" and manager "Consultations" tab. */
export const ConsultHub = Hub;
/** Manager / admin: the salon's product lines (/app/product-lines). */
export const ProductLines = ProductLinesPage;

export const routes: FeatureRoute[] = [
  { path: 'consult/new', Component: ConsultIntake },
  { path: 'consult/:id', Component: ConsultRecord },
  { path: 'consult/:id/edit', Component: ConsultFlow },
  { path: 'consult/:id/review', Component: ConsultReview },
  { path: 'consult/:id/summary', Component: ConsultSummaryPage },
];
