import type { StudioProjectManifest } from '@cad-studio/cad-core';

export const manifest: StudioProjectManifest = {
  id: 'nuphy-desk-kit',
  name: 'NuPhy Air75 V2 Tray & Mouse Cradle',
  tag: 'Tray + Cradle + SVG',
  tagline: 'Flush NuPhy slide-in tray, 4:3 veneer mouse pad (+0.20 mm Glowforge SVG), printed 45° locators + M3×16, Haste 2 cradle & fit gauges',
  directory: 'projects/nuphy-desk-kit',
  order: 2,
  loader: () => import('./App'),
};
