import { createCadWorkerClient } from '@cad-studio/cad-core';
import type { TemplateProjectConfig } from './params';
import type { PartId } from './parts';

export type { SerializedPartMesh } from './cadWorker';

export const cadClient = createCadWorkerClient<TemplateProjectConfig, PartId>(
  () => new Worker(new URL('./cadWorker.ts', import.meta.url), { type: 'module' })
);
