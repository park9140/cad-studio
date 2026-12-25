import { createCadWorkerClient } from '@cad-studio/cad-core';
import type { HawthorneEinsteinConfig } from './params';
import type { PartId } from './parts';

export type { SerializedPartMesh } from './cadWorker';

export const cadClient = createCadWorkerClient<HawthorneEinsteinConfig, PartId>(
  () => new Worker(new URL('./cadWorker.ts', import.meta.url), { type: 'module' })
);
