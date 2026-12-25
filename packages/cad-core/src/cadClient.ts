import type {
  CadWorkerRequest,
  CadWorkerResponse,
  SerializedPartMesh,
} from './types';

interface PendingRequest<T, TPartId extends string> {
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
  onProgress?: (completed: number, total: number, currentPart: TPartId) => void;
}

export interface CadWorkerClient<TConfig, TPartId extends string = string> {
  waitReady(): Promise<void>;
  buildAll(
    config: TConfig,
    onProgress?: (completed: number, total: number, currentPart: TPartId) => void
  ): Promise<{ parts: Partial<Record<TPartId, SerializedPartMesh<TPartId>>>; elapsedMs: number }>;
  exportPart(
    config: TConfig,
    partId: TPartId,
    format: 'stl' | 'step' | '3mf'
  ): Promise<{ filename: string; blob: Blob }>;
  exportAllZip(
    config: TConfig,
    onProgress?: (completed: number, total: number, currentPart: TPartId) => void
  ): Promise<{ filename: string; blob: Blob }>;
}

export function createCadWorkerClient<TConfig, TPartId extends string = string>(
  createWorker: () => Worker
): CadWorkerClient<TConfig, TPartId> {
  let worker: Worker | null = null;
  let nextRequestId = 1;
  const pending = new Map<number, PendingRequest<unknown, TPartId>>();
  let readyResolve: (() => void) | null = null;
  let readyPromise: Promise<void> | null = null;

  const ensureWorker = (): Worker => {
    if (worker) return worker;

    readyPromise = new Promise<void>((res) => {
      readyResolve = res;
    });

    worker = createWorker();

    worker.onmessage = (event: MessageEvent<CadWorkerResponse<TPartId>>) => {
      const msg = event.data;
      if (msg.type === 'ready') {
        readyResolve?.();
        return;
      }
      if (msg.type === 'progress') {
        const entry = pending.get(msg.requestId);
        entry?.onProgress?.(msg.completed, msg.total, msg.currentPart);
        return;
      }
      if (msg.type === 'error') {
        if (msg.requestId !== undefined) {
          const entry = pending.get(msg.requestId);
          if (entry) {
            pending.delete(msg.requestId);
            entry.reject(new Error(msg.message));
          }
        } else {
          console.error('CAD worker init error:', msg.message);
        }
        return;
      }
      if (msg.type === 'buildAllResult' || msg.type === 'exportResult') {
        const entry = pending.get(msg.requestId);
        if (entry) {
          pending.delete(msg.requestId);
          entry.resolve(msg);
        }
      }
    };

    worker.onerror = (err) => {
      console.error('CAD worker fatal error:', err);
    };

    return worker;
  };

  return {
    async waitReady() {
      ensureWorker();
      await readyPromise;
    },

    async buildAll(config, onProgress) {
      const w = ensureWorker();
      const requestId = nextRequestId++;
      const res = await new Promise<Extract<CadWorkerResponse<TPartId>, { type: 'buildAllResult' }>>(
        (resolve, reject) => {
          pending.set(requestId, {
            resolve: resolve as (v: unknown) => void,
            reject,
            onProgress,
          });
          w.postMessage({ type: 'buildAll', requestId, config } satisfies CadWorkerRequest<TConfig, TPartId>);
        }
      );
      return { parts: res.parts, elapsedMs: res.elapsedMs };
    },

    async exportPart(config, partId, format) {
      const w = ensureWorker();
      const requestId = nextRequestId++;
      const res = await new Promise<Extract<CadWorkerResponse<TPartId>, { type: 'exportResult' }>>(
        (resolve, reject) => {
          pending.set(requestId, {
            resolve: resolve as (v: unknown) => void,
            reject,
          });
          w.postMessage({
            type: 'exportPart',
            requestId,
            config,
            partId,
            format,
          } satisfies CadWorkerRequest<TConfig, TPartId>);
        }
      );
      return { filename: res.filename, blob: res.blob };
    },

    async exportAllZip(config, onProgress) {
      const w = ensureWorker();
      const requestId = nextRequestId++;
      const res = await new Promise<Extract<CadWorkerResponse<TPartId>, { type: 'exportResult' }>>(
        (resolve, reject) => {
          pending.set(requestId, {
            resolve: resolve as (v: unknown) => void,
            reject,
            onProgress,
          });
          w.postMessage({
            type: 'exportAllZip',
            requestId,
            config,
          } satisfies CadWorkerRequest<TConfig, TPartId>);
        }
      );
      return { filename: res.filename, blob: res.blob };
    },
  };
}
