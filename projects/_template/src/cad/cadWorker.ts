import JSZip from 'jszip';
import occtWasmUrl from 'occt-wasm/dist/occt-wasm.wasm?url';
import { OcctKernel } from 'occt-wasm';
import {
  exportSTEP,
  exportSTL,
  mesh,
  meshEdges,
  OcctWasmAdapter,
  prewarm,
  registerKernel,
  toBufferGeometryData,
  toLineGeometryData,
  unwrap,
} from 'brepjs';
import {
  buildMultiMaterial3MF,
  type CadWorkerRequest,
  type CadWorkerResponse,
  findSwatchById,
  getPrinterFilamentInfo,
  type SerializedPartMesh as CoreSerializedPartMesh,
} from '@cad-studio/cad-core';
import { computeDerivedSpecs, type TemplateProjectConfig } from './params';
import { buildPartById, type BuiltPart, getActivePartIds, type PartId } from './parts';

export type SerializedPartMesh = CoreSerializedPartMesh<PartId>;

let kernelReadyPromise: Promise<void> | null = null;
const partCache = new Map<string, BuiltPart>();

async function ensureKernel(): Promise<void> {
  if (!kernelReadyPromise) {
    kernelReadyPromise = (async () => {
      const kernel = await OcctKernel.init({ wasm: occtWasmUrl });
      registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
      prewarm();
    })();
  }
  return kernelReadyPromise;
}

function getOrBuildPart(config: TemplateProjectConfig, partId: PartId): BuiltPart {
  const key = JSON.stringify({
    partId,
    hookWidthMm: config.hookWidthMm,
    hookDepthMm: config.hookDepthMm,
    backplateHeightMm: config.backplateHeightMm,
    backplateThickMm: config.backplateThickMm,
    hookTipRiseMm: config.hookTipRiseMm,
    tpuSaddleThickMm: config.tpuSaddleThickMm,
  });
  const cached = partCache.get(key);
  if (cached) return cached;
  if (partCache.size > 24) partCache.clear();
  const built = buildPartById(config, partId);
  partCache.set(key, built);
  return built;
}

function serializePartForViewport(built: BuiltPart): SerializedPartMesh {
  const shapeMesh = mesh(built.solid, { tolerance: 0.16, angularTolerance: 0.35, cache: false });
  const buf = toBufferGeometryData(shapeMesh);
  const edgeMesh = meshEdges(built.solid, { tolerance: 0.2, angularTolerance: 0.45, cache: false });
  const lineBuf = toLineGeometryData(edgeMesh);

  return {
    id: built.id,
    volumeMm3: built.volumeMm3,
    bbox: built.bbox,
    position: buf.position,
    normal: buf.normal,
    index: buf.index,
    edgePosition: lineBuf.position,
  };
}

async function exportMultiMatHookBlob(config: TemplateProjectConfig): Promise<Blob> {
  const specs = computeDerivedSpecs(config);
  const rigid = getOrBuildPart(config, 'wall_hook_body');
  const tpu = getOrBuildPart(config, 'grip_pad_tpu');
  const rMesh = mesh(rigid.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const tMesh = mesh(tpu.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const rSw = findSwatchById(config.rigidColorId);
  const tSw = findSwatchById(config.tpuColorId);
  const rInfo = getPrinterFilamentInfo(config.printerProfile, config.rigidMaterial);
  const tInfo = getPrinterFilamentInfo(config.printerProfile, config.tpuMaterial);

  return buildMultiMaterial3MF(
    [
      {
        name: 'wall_hook_body_T1',
        materialName: `T1_${rInfo.shortLabel}_${rSw?.name ?? 'Orange'}`,
        colorHex: rSw?.hex ?? '#FB7E1B',
        vertices: rMesh.vertices,
        triangles: rMesh.triangles,
      },
      {
        name: 'grip_pad_tpu_T2',
        materialName: `T2_${tInfo.shortLabel}_${tSw?.name ?? 'Yellow'}`,
        colorHex: tSw?.hex ?? '#F5CE00',
        vertices: tMesh.vertices,
        triangles: tMesh.triangles,
      },
    ],
    'SnapFit_Wall_Hook_MultiMaterial',
    [specs.printer.bedXMm * 0.5 - 20, specs.printer.bedYMm * 0.5, 0]
  );
}

self.onmessage = async (event: MessageEvent<CadWorkerRequest<TemplateProjectConfig, PartId>>) => {
  const req = event.data;
  try {
    await ensureKernel();

    if (req.type === 'buildAll') {
      const t0 = performance.now();
      const ids = getActivePartIds();
      const parts: Partial<Record<PartId, SerializedPartMesh>> = {};
      const transferables: Transferable[] = [];

      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        self.postMessage({
          type: 'progress',
          requestId: req.requestId,
          completed: i,
          total: ids.length,
          currentPart: id,
        } satisfies CadWorkerResponse<PartId>);
        const built = getOrBuildPart(req.config, id);
        const s = serializePartForViewport(built);
        parts[id] = s;
        transferables.push(s.position.buffer, s.normal.buffer, s.index.buffer, s.edgePosition.buffer);
      }

      self.postMessage(
        {
          type: 'buildAllResult',
          requestId: req.requestId,
          parts,
          elapsedMs: performance.now() - t0,
        } satisfies CadWorkerResponse<PartId>,
        { transfer: transferables }
      );
    } else if (req.type === 'exportPart') {
      const built = getOrBuildPart(req.config, req.partId);
      let blob: Blob;
      let filename = `${req.partId}.${req.format}`;
      if (req.format === 'stl') {
        blob = unwrap(exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true }));
      } else if (req.format === 'step') {
        blob = unwrap(exportSTEP(built.solid));
      } else if (req.partId === 'wall_hook_body' || req.partId === 'grip_pad_tpu') {
        blob = await exportMultiMatHookBlob(req.config);
        filename = `wall_hook_multimaterial_${req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1'}.3mf`;
      } else {
        const m = mesh(built.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
        const specs = computeDerivedSpecs(req.config);
        blob = await buildMultiMaterial3MF(
          [
            {
              name: req.partId,
              materialName: `T1_${req.config.rigidMaterial}`,
              colorHex: specs.colors.rigidHex,
              vertices: m.vertices,
              triangles: m.triangles,
            },
          ],
          req.partId,
          [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0]
        );
      }
      self.postMessage({ type: 'exportResult', requestId: req.requestId, filename, blob } satisfies CadWorkerResponse<PartId>);
    } else if (req.type === 'exportAllZip') {
      const zip = new JSZip();
      const ids = getActivePartIds();
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        self.postMessage({
          type: 'progress',
          requestId: req.requestId,
          completed: i,
          total: ids.length,
          currentPart: id,
        } satisfies CadWorkerResponse<PartId>);
        const built = getOrBuildPart(req.config, id);
        zip.file(`stl/${id}.stl`, unwrap(exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true })));
        zip.file(`step/${id}.step`, unwrap(exportSTEP(built.solid)));
      }
      zip.file('3mf/wall_hook_multimaterial.3mf', await exportMultiMatHookBlob(req.config));
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename: 'snap_fit_wall_hook_cad_kit.zip',
        blob: zipBlob,
      } satisfies CadWorkerResponse<PartId>);
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId: 'requestId' in req ? req.requestId : undefined,
      message: err instanceof Error ? err.message : String(err),
    } satisfies CadWorkerResponse<PartId>);
  }
};

ensureKernel()
  .then(() => self.postMessage({ type: 'ready' } satisfies CadWorkerResponse<PartId>))
  .catch((err) =>
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    } satisfies CadWorkerResponse<PartId>)
  );
