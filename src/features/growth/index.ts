import type { FeatureRoute } from '../routes';
import { StaffPortfolio } from './portfolio';
import { PhotoRequests, ProDetail } from './pros';

export { MyPortfolioPage, PublicPortfolio } from './portfolio';
export { FindPro } from './pros';
export { BusinessFeatures } from './business';
export { Messages } from './messages';
export { ImportData, BulkLessons } from './imports';

export const routes: FeatureRoute[] = [
  { path: 'portfolio/:userId', Component: StaffPortfolio },
  { path: 'pros/:userId', Component: ProDetail },
  { path: 'photo-requests', Component: PhotoRequests },
];
