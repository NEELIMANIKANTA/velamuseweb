import type { FeatureRoute } from '../routes';
import Payments from './Payments';
import Plans from './Plans';
import YourPlan from './YourPlan';
import Membership from './Membership';
import StudioMemberships from './StudioMemberships';
import Business from './Business';

export { Payments, Plans, YourPlan, Membership, StudioMemberships, Business };
export { PlanBanner, planBlocked, blockedMessage, useBillingMe } from './shared';

/** Students reach "Your plan" from Profile (it isn't in their navigation). */
export const routes: FeatureRoute[] = [{ path: 'plan', Component: YourPlan }];
