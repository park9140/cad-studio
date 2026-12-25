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
  computeSchemaGeometryFingerprint,
  getPrinterFilamentInfo,
  type SerializedPartMesh as CoreSerializedPartMesh,
} from '@cad-studio/cad-core';
import { type CedarSlatHookConfig, computeDerivedSpecs, PARAMETER_SECTIONS } from './params';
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

function getOrBuildPart(config: CedarSlatHookConfig, partId: PartId): BuiltPart {
  const key = `${partId}:${computeSchemaGeometryFingerprint(config, PARAMETER_SECTIONS)}`;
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

function shiftVertices(verts: Float32Array | number[], dx: number, dy: number, dz: number): Float32Array {
  const out = new Float32Array(verts.length);
  for (let i = 0; i < verts.length; i += 3) {
    out[i] = verts[i] + dx;
    out[i + 1] = verts[i + 1] + dy;
    out[i + 2] = verts[i + 2] + dz;
  }
  return out;
}

async function exportKit3mfBlob(config: CedarSlatHookConfig): Promise<Blob> {
  const specs = computeDerivedSpecs(config);
  const hook = getOrBuildPart(config, 'hook_body');
  const spring = getOrBuildPart(config, 'spring_back');
  const pin = getOrBuildPart(config, 'square_pin');
  const wedge = getOrBuildPart(config, 'lock_wedge');

  const hMesh = mesh(hook.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const sMesh = mesh(spring.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const pMesh = mesh(pin.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const wMesh = mesh(wedge.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const fInfo = getPrinterFilamentInfo(config.printerProfile, config.rigidMaterial);

  return buildMultiMaterial3MF(
    [
      {
        name: 'hook_body',
        materialName: `T1_${fInfo.shortLabel}_${specs.colors.bodyName}`,
        colorHex: specs.colors.bodyHex,
        vertices: shiftVertices(hMesh.vertices, -20, 20, 0),
        triangles: hMesh.triangles,
      },
      {
        name: 'spring_back',
        materialName: `T2_${fInfo.shortLabel}_${specs.colors.toggleName}`,
        colorHex: specs.colors.toggleHex,
        vertices: shiftVertices(sMesh.vertices, 0, -4, 0),
        triangles: sMesh.triangles,
      },
      {
        name: 'square_pin',
        materialName: `T2_${fInfo.shortLabel}_${specs.colors.toggleName}`,
        colorHex: specs.colors.toggleHex,
        vertices: shiftVertices(pMesh.vertices, -14, -38, 0),
        triangles: pMesh.triangles,
      },
      {
        name: 'lock_wedge',
        materialName: `T2_${fInfo.shortLabel}_${specs.colors.toggleName}`,
        colorHex: specs.colors.toggleHex,
        vertices: shiftVertices(wMesh.vertices, 14, -38, 0),
        triangles: wMesh.triangles,
      },
    ],
    'Cedar_Slat_Toggle_Hook_Kit',
    [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0]
  );
}

self.onmessage = async (event: MessageEvent<CadWorkerRequest<CedarSlatHookConfig, PartId>>) => {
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
      } else if (req.partId === 'test_fit_coupon') {
        const m = mesh(built.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
        const specs = computeDerivedSpecs(req.config);
        blob = await buildMultiMaterial3MF(
          [
            {
              name: req.partId,
              materialName: `T1_${req.config.rigidMaterial}`,
              colorHex: specs.colors.bodyHex,
              vertices: m.vertices,
              triangles: m.triangles,
            },
          ],
          req.partId,
          [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0]
        );
      } else {
        blob = await exportKit3mfBlob(req.config);
        filename = `cedar_slat_hook_kit_${req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1'}.3mf`;
      }
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename,
        blob,
      } satisfies CadWorkerResponse<PartId>);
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
        zip.file(
          `stl/${id}.stl`,
          unwrap(exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true }))
        );
        zip.file(`step/${id}.step`, unwrap(exportSTEP(built.solid)));
      }
      zip.file('3mf/cedar_slat_hook_kit.3mf', await exportKit3mfBlob(req.config));
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename: 'cedar_slat_hook_cad_kit.zip',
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
