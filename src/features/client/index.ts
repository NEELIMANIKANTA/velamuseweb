import type { FeatureRoute } from '../routes';
import ClientHome from './ClientHome';
import ClientBookings from './ClientBookings';
import ClientJourney, { JourneyRecord } from './Journey';
import BookVisit from './BookVisit';
import ServiceDetail from './ServiceDetail';
import Inspiration from './Inspiration';

export { ClientHome, ClientBookings, ClientJourney, Inspiration };

export const routes: FeatureRoute[] = [
  { path: 'book', Component: BookVisit },
  { path: 'services/:id', Component: ServiceDetail },
  { path: 'journey/:id', Component: JourneyRecord },
];
