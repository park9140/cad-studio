import type { StudioProjectManifest } from '@cad-studio/cad-core';

export const manifest: StudioProjectManifest = {
  id: 'hawthorne-phoenix-einstein',
  name: 'Hawthorne Phoenix Einstein Tile',
  tag: '2-Layer Multi-Color',
  tagline:
    '2-layer face-down Yellow + Red woven-orange Hawthorne Elementary Phoenix emblem subdivided into interlocking aperiodic Einstein Hat monotiles.',
  directory: 'projects/hawthorne-phoenix-einstein',
  order: 2,
  loader: () => import('./App'),
};
