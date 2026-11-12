import type { FeatureRoute } from '../routes';
import HomeContent from './HomeContent';
import PackageDetail from './PackageDetail';

export { HomeContent };
export { HomeCarousel, PackageRow, PackageInfo, MyPackageCard, usePublicHome, useMyPackages } from './shared';

/** /app/packages/:id — one package for a client (book a one-visit package, or buy a set of visits). */
export const routes: FeatureRoute[] = [{ path: 'packages/:id', Component: PackageDetail }];
