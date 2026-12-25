import type { StudioProjectManifest } from '@cad-studio/cad-core';

export type StudioProjectEntry = StudioProjectManifest;

const discovered = import.meta.glob<{ manifest: StudioProjectManifest }>(
  '../projects/*/src/project.manifest.ts',
  { eager: true }
);

export const STUDIO_PROJECTS: ReadonlyArray<StudioProjectEntry> = Object.values(discovered)
  .map((mod) => mod.manifest)
  .sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || a.name.localeCompare(b.name));
