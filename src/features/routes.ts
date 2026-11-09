import type { ComponentType } from 'react';

/** A screen reachable at /app/<path> that isn't in the navigation (details, flows). */
export interface FeatureRoute {
  path: string;
  Component: ComponentType;
}
