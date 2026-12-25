import type { StudioProjectManifest } from '@cad-studio/cad-core';

export const manifest: StudioProjectManifest = {
  id: 'lego-table',
  name: 'LEGO Table & Pinwheel Bins',
  tag: '37-Plate Production Kit',
  tagline: '6×6 stud deck, C-wrap dovetails, 32 support-free bins & 1×2 shelf',
  directory: 'projects/lego-table',
  order: 1,
  loader: () => import('./App'),
};
