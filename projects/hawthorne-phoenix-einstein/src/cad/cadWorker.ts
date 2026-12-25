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
  type CadWorkerRequest,
  type CadWorkerResponse,
  findSwatchById,
  getPrinterFilamentInfo,
  type SerializedPartMesh as CoreSerializedPartMesh,
} from '@cad-studio/cad-core';
import { exportBambuMultiColor3MF } from './exportBambu3mf';
import { getArtworkGeometryKey } from './interlaceGeometry';
import { computeDerivedSpecs, type HawthorneEinsteinConfig } from './params';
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

function getOrBuildPart(config: HawthorneEinsteinConfig, partId: PartId): BuiltPart {
  const key = `${partId}:${getArtworkGeometryKey(config)}`;
  const cached = partCache.get(key);
  if (cached) return cached;
  if (partCache.size > 16) partCache.clear();
  const built = buildPartById(config, partId);
  partCache.set(key, built);
  return built;
}

function serializePartForViewport(built: BuiltPart): SerializedPartMesh {
  const shapeMesh = mesh(built.solid, { tolerance: 0.08, angularTolerance: 0.35, cache: false });
  const buf = toBufferGeometryData(shapeMesh);
  const edgeMesh = meshEdges(built.solid, { tolerance: 0.14, angularTolerance: 0.45, cache: false });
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

async function exportEmblem3MF(
  config: HawthorneEinsteinConfig,
  assemblyName: string
): Promise<Blob> {
  const specs = computeDerivedSpecs(config);
  const ySw = findSwatchById(config.yellowColorId);
  const rSw = findSwatchById(config.redColorId);
  const fInfo = getPrinterFilamentInfo(config.printerProfile, config.filamentMaterial);
  const yellow = getOrBuildPart(config, 'emblem_yellow');
  const red = getOrBuildPart(config, 'emblem_red');
  const yMesh = mesh(yellow.solid, { tolerance: 0.05, angularTolerance: 0.3, cache: false });
  const rMesh = mesh(red.solid, { tolerance: 0.05, angularTolerance: 0.3, cache: false });

  const parts = [
    {
      name: 'emblem_yellow_T1',
      materialName: `T1_${fInfo.shortLabel}_${ySw?.name ?? 'Yellow'}`,
      colorHex: ySw?.hex ?? '#F4C032',
      vertices: yMesh.vertices,
      triangles: yMesh.triangles,
    },
    {
      name: 'emblem_red_T2',
      materialName: `T2_${fInfo.shortLabel}_${rSw?.name ?? 'Red'}`,
      colorHex: rSw?.hex ?? '#E72F1D',
      vertices: rMesh.vertices,
      triangles: rMesh.triangles,
    },
  ];
  if (config.interlacePattern === 'three-color-solid') {
    const orange = getOrBuildPart(config, 'emblem_orange');
    const oMesh = mesh(orange.solid, { tolerance: 0.05, angularTolerance: 0.3, cache: false });
    parts.push({
      name: 'emblem_orange_T3',
      materialName: `T3_${fInfo.shortLabel}_Orange`,
      colorHex: '#F26B1D',
      vertices: oMesh.vertices,
      triangles: oMesh.triangles,
    });
  }

  return exportBambuMultiColor3MF(
    parts,
    assemblyName,
    [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0],
    {
      printerProfile: config.printerProfile,
      filamentMaterial: config.filamentMaterial,
      layerHeightMm: config.layerHeightMm,
    }
  );
}

async function exportTwoColor3MF(
  config: HawthorneEinsteinConfig,
  yellowId: PartId,
  redId: PartId,
  assemblyName: string
): Promise<Blob> {
  const specs = computeDerivedSpecs(config);
  const yellow = getOrBuildPart(config, yellowId);
  const red = getOrBuildPart(config, redId);
  const yMesh = mesh(yellow.solid, { tolerance: 0.05, angularTolerance: 0.3, cache: false });
  const rMesh = mesh(red.solid, { tolerance: 0.05, angularTolerance: 0.3, cache: false });
  const ySw = findSwatchById(config.yellowColorId);
  const rSw = findSwatchById(config.redColorId);
  const fInfo = getPrinterFilamentInfo(config.printerProfile, config.filamentMaterial);

  return exportBambuMultiColor3MF(
    [
      {
        name: `${yellowId}_T1`,
        materialName: `T1_${fInfo.shortLabel}_${ySw?.name ?? 'Yellow'}`,
        colorHex: ySw?.hex ?? '#F4C032',
        vertices: yMesh.vertices,
        triangles: yMesh.triangles,
      },
      {
        name: `${redId}_T2`,
        materialName: `T2_${fInfo.shortLabel}_${rSw?.name ?? 'Red'}`,
        colorHex: rSw?.hex ?? '#E72F1D',
        vertices: rMesh.vertices,
        triangles: rMesh.triangles,
      },
    ],
    assemblyName,
    [specs.printer.bedXMm * 0.5, specs.printer.bedYMm * 0.5, 0],
    {
      printerProfile: config.printerProfile,
      filamentMaterial: config.filamentMaterial,
      layerHeightMm: config.layerHeightMm,
    }
  );
}

self.onmessage = async (
  event: MessageEvent<CadWorkerRequest<HawthorneEinsteinConfig, PartId>>
) => {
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
        transferables.push(
          s.position.buffer,
          s.normal.buffer,
          s.index.buffer,
          s.edgePosition.buffer
        );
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
      const pTag = req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1';
      let blob: Blob;
      let filename = `${req.partId}.${req.format}`;
      if (req.format === 'stl') {
        blob = unwrap(
          exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true })
        );
      } else if (req.format === 'step') {
        blob = unwrap(exportSTEP(built.solid));
      } else if (
        req.partId === 'emblem_yellow' ||
        req.partId === 'emblem_red' ||
        req.partId === 'emblem_orange'
      ) {
        blob = await exportEmblem3MF(
          req.config,
          req.config.interlacePattern === 'three-color-solid'
            ? 'Hawthorne_Phoenix_Einstein_3Color'
            : 'Hawthorne_Phoenix_Einstein_2Color'
        );
        filename = `hawthorne_phoenix_einstein_${pTag}.3mf`;
      } else {
        blob = await exportTwoColor3MF(
          req.config,
          'test_swatch_yellow',
          'test_swatch_red',
          'Hawthorne_Calibration_Swatch_2Color'
        );
        filename = `hawthorne_calibration_swatch_${pTag}.3mf`;
      }
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename,
        blob,
      } satisfies CadWorkerResponse<PartId>);
    } else if (req.type === 'exportAllZip') {
      const zip = new JSZip();
      const ids = getActivePartIds(req.config);
      const pTag = req.config.printerProfile === 'bambu-p3c' ? 'P3C' : 'U1';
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
      }
      zip.file(
        `3mf/hawthorne_phoenix_einstein_${pTag}.3mf`,
        await exportEmblem3MF(
          req.config,
          req.config.interlacePattern === 'three-color-solid'
            ? 'Hawthorne_Phoenix_Einstein_3Color'
            : 'Hawthorne_Phoenix_Einstein_2Color'
        )
      );
      zip.file(
        `3mf/hawthorne_calibration_swatch_${pTag}.3mf`,
        await exportTwoColor3MF(
          req.config,
          'test_swatch_yellow',
          'test_swatch_red',
          'Hawthorne_Calibration_Swatch_2Color'
        )
      );
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      self.postMessage({
        type: 'exportResult',
        requestId: req.requestId,
        filename: `hawthorne_phoenix_einstein_kit_${pTag}.zip`,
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
