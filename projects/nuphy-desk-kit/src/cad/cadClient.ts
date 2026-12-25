import { createCadWorkerClient } from '@cad-studio/cad-core';
import type { NuphyDeskKitConfig } from './params';
import type { PartId } from './parts';

export type { SerializedPartMesh } from './cadWorker';

export const cadClient = createCadWorkerClient<NuphyDeskKitConfig, PartId>(
  () => new Worker(new URL('./cadWorker.ts', import.meta.url), { type: 'module' })
);
