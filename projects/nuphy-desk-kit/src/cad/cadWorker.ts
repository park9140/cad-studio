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
  type ThreeMfMeshPart,
} from '@cad-studio/cad-core';
import { getBedJobs } from './assembly';
import { computeDerivedSpecs, type NuphyDeskKitConfig } from './params';
import { buildPartById, type BuiltPart, getActivePartIds, type PartId } from './parts';
import { geometryFingerprint } from './prebuiltMeshes';
import { buildGlowforgeVeneerStripSvgs, buildGlowforgeVeneerSvg } from './veneerSvg';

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

function getOrBuildPart(config: NuphyDeskKitConfig, partId: PartId): BuiltPart {
  const key = `${partId}:${geometryFingerprint(config)}`;
  const cached = partCache.get(key);
  if (cached) return cached;
  if (partCache.size > 48) partCache.clear();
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

async function exportMultiMatCradleBlob(config: NuphyDeskKitConfig): Promise<Blob> {
  const specs = computeDerivedSpecs(config);
  const rigid = getOrBuildPart(config, 'mouse_wall_cradle');
  const rMesh = mesh(rigid.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
  const rSw = findSwatchById(config.rigidColorId);
  const rInfo = getPrinterFilamentInfo(config.printerProfile, config.rigidMaterial);

  const parts: ThreeMfMeshPart[] = [
    {
      name: 'mouse_wall_cradle_T1',
      materialName: `T1_${rInfo.shortLabel}_${rSw?.name ?? 'Black'}`,
      colorHex: rSw?.hex ?? '#1B1D22',
      vertices: rMesh.vertices,
      triangles: rMesh.triangles,
    },
  ];

  if (config.includeCradleTpuPad) {
    const tpu = getOrBuildPart(config, 'mouse_cradle_tpu_pad');
    const tMesh = mesh(tpu.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
    const tSw = findSwatchById(config.tpuColorId);
    const tInfo = getPrinterFilamentInfo(config.printerProfile, config.tpuMaterial);
    parts.push({
      name: 'mouse_cradle_tpu_pad_T2',
      materialName: `T2_${tInfo.shortLabel}_${tSw?.name ?? 'Dark Gray'}`,
      colorHex: tSw?.hex ?? '#4B5158',
      vertices: tMesh.vertices,
      triangles: tMesh.triangles,
      offset: [0, 12.4, 4.6],
    });
  }

  return buildMultiMaterial3MF(
    parts,
    'HyperX_Pulsefire_Haste2_Wall_Cradle',
    [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5 - 25, 0]
  );
}

self.onmessage = async (event: MessageEvent<CadWorkerRequest<NuphyDeskKitConfig, PartId>>) => {
  const req = event.data;
  try {
    await ensureKernel();

    if (req.type === 'buildAll') {
      const t0 = performance.now();
      const ids = getActivePartIds(req.config);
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
      } else if (req.partId === 'mouse_wall_cradle' || req.partId === 'mouse_cradle_tpu_pad') {
        blob = await exportMultiMatCradleBlob(req.config);
        filename = `mouse_wall_cradle_${req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1'}.3mf`;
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
          [
            specs.printer.bedXMm * 0.5 - (built.bbox.xMin + built.bbox.xMax) * 0.5,
            specs.printer.bedYMm * 0.5 - (built.bbox.yMin + built.bbox.yMax) * 0.5,
            0,
          ]
        );
      }
      self.postMessage({ type: 'exportResult', requestId: req.requestId, filename, blob } satisfies CadWorkerResponse<PartId>);
    } else if (req.type === 'exportAllZip') {
      const zip = new JSZip();
      const specs = computeDerivedSpecs(req.config);
      const rSw = findSwatchById(req.config.rigidColorId);
      const tSw = findSwatchById(req.config.tpuColorId);
      const rInfo = getPrinterFilamentInfo(req.config.printerProfile, req.config.rigidMaterial);
      const tInfo = getPrinterFilamentInfo(req.config.printerProfile, req.config.tpuMaterial);
      const ids = getActivePartIds(req.config);
      const builtParts = new Map<PartId, BuiltPart>();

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
        builtParts.set(id, built);
        zip.file(`stl/${id}.stl`, unwrap(exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true })));
        zip.file(`step/${id}.step`, unwrap(exportSTEP(built.solid)));

        const isTpu = id === 'mouse_cradle_tpu_pad' || id === 'tray_tpu_foot';
        const pm = mesh(built.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
        zip.file(
          `3mf/parts/${id}.3mf`,
          await buildMultiMaterial3MF(
            [
              {
                name: id,
                materialName: isTpu
                  ? `T2_${tInfo.shortLabel}_${tSw?.name ?? 'Dark Gray'}`
                  : `T1_${rInfo.shortLabel}_${rSw?.name ?? 'Black'}`,
                colorHex: isTpu ? specs.colors.tpuHex : specs.colors.rigidHex,
                vertices: pm.vertices,
                triangles: pm.triangles,
              },
            ],
            id,
            [
              specs.printer.bedXMm * 0.5 - (built.bbox.xMin + built.bbox.xMax) * 0.5,
              specs.printer.bedYMm * 0.5 - (built.bbox.yMin + built.bbox.yMax) * 0.5,
              0,
            ]
          )
        );
      }

      // Export all 6 pre-arranged Bambu Lab P3C / Snapmaker U1 print plates as ready-to-slice .3mf files
      const jobs = getBedJobs(req.config);
      const plateTag = req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1';
      for (let pIdx = 0; pIdx < jobs.length; pIdx++) {
        const job = jobs[pIdx];
        const plateMeshParts = job.placements
          .map((bp) => {
            const b = builtParts.get(bp.partId);
            if (!b) return null;
            const m = mesh(b.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
            const isTpu = bp.materialKey === 'tpu';
            return {
              name: bp.key,
              materialName: isTpu
                ? `T2_${tInfo.shortLabel}_${tSw?.name ?? 'Dark Gray'}`
                : `T1_${rInfo.shortLabel}_${rSw?.name ?? 'Black'}`,
              colorHex: isTpu ? specs.colors.tpuHex : specs.colors.rigidHex,
              vertices: m.vertices,
              triangles: m.triangles,
              offset: bp.position,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        if (plateMeshParts.length > 0) {
          zip.file(
            `3mf/plates/plate${pIdx + 1}_${job.id}_${plateTag}.3mf`,
            await buildMultiMaterial3MF(
              plateMeshParts,
              `Plate_${pIdx + 1}_${job.id}`,
              [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0],
              true
            )
          );
        }
      }

      zip.file('3mf/mouse_wall_cradle_multimaterial.3mf', await exportMultiMatCradleBlob(req.config));
      const svg = buildGlowforgeVeneerSvg(req.config);
      zip.file(
        `laser_glowforge/veneer_inlay_${req.config.veneerLayout}_kerf_${req.config.laserKerfMm.toFixed(2)}mm.svg`,
        svg
      );
      if (req.config.veneerLayout === 'strip-135mm') {
        const stripSvgs = buildGlowforgeVeneerStripSvgs(req.config);
        for (const stripFile of stripSvgs) {
          zip.file(`laser_glowforge/${stripFile.filename}`, stripFile.svg);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename: 'nuphy_air75_tray_and_pulsefire_cradle_kit.zip',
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
