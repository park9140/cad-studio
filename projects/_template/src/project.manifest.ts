import type { StudioProjectManifest } from '@cad-studio/cad-core';

export const manifest: StudioProjectManifest = {
  id: 'starter-template',
  name: 'Snap-Fit Wall Hook',
  tag: 'Starter Template',
  tagline: 'Declarative starter: side-print hook + T-slot TPU grip + #6 coupon',
  directory: 'projects/_template',
  order: 99,
  loader: () => import('./App'),
};
