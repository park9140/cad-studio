import type { StudioProjectManifest } from '@cad-studio/cad-core';

export const manifest: StudioProjectManifest = {
  id: 'cedar-slat-hook',
  name: 'Cedar Slat Toggle Hook',
  tag: 'Split-Pin Wedge Lock',
  tagline: '4-part support-free slat hook w/ detached side-print spring back, square split-pin & lock wedge',
  directory: 'projects/cedar-slat-hook',
  order: 4,
  loader: () => import('./App'),
};
