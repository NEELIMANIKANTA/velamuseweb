import type { FeatureRoute } from '../routes';
import { CoursePage, EducatorPage } from './Course';
import { CourseEditor } from './Teach';

export { Marketplace } from './Marketplace';

export const routes: FeatureRoute[] = [
  // 'educators' and 'teach' have two parts, so they are never read as a course id
  { path: 'marketplace/educators/:id', Component: EducatorPage },
  { path: 'marketplace/teach/:id', Component: CourseEditor },
  { path: 'marketplace/:id', Component: CoursePage },
];
