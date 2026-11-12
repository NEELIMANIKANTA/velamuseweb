import type { FeatureRoute } from '../routes';
import Payments from './Payments';
import Plans from './Plans';
import YourPlan from './YourPlan';

export { Payments, Plans, YourPlan };
export { PlanBanner, planBlocked, blockedMessage, useBillingMe } from './shared';

/** Students reach "Your plan" from Profile (it isn't in their navigation). */
export const routes: FeatureRoute[] = [{ path: 'plan', Component: YourPlan }];
