import type { FeatureRoute } from '../routes';
import { ClientOffers } from './Offers';

export { Marketing } from './Marketing';
export { TextingDefaults } from './TextingDefaults';
export { ClientOffers };

export const routes: FeatureRoute[] = [
  // Clients: Profile > Offers from businesses
  { path: 'offers', Component: ClientOffers },
];
