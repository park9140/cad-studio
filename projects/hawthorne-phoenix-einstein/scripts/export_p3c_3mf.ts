import fs from 'node:fs';
import path from 'node:path';
import { OcctKernel } from 'occt-wasm';
import {
  mesh,
  OcctWasmAdapter,
  prewarm,
  registerKernel,
  toBufferGeometryData,
} from 'brepjs';
import { exportBambuMultiColor3MF, exportBambuTwoColor3MF } from '../src/cad/exportBambu3mf';
import { DEFAULT_CONFIG } from '../src/cad/params';
import { buildPartById, getActivePartIds, type PartId } from '../src/cad/parts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'exports');

function toBinaryStl(positions: Float32Array, indices: Uint32Array): Buffer {
  const numTris = Math.floor(indices.length / 3);
  const buf = Buffer.allocUnsafe(84 + numTris * 50);
  buf.fill(0, 0, 80);
  buf.write('Hawthorne Phoenix Einstein Tile STL', 0, 'ascii');
  buf.writeUInt32LE(numTris, 80);
  let offset = 84;
  for (let i = 0; i < numTris; i++) {
    const i0 = indices[i * 3] * 3;
    const i1 = indices[i * 3 + 1] * 3;
    const i2 = indices[i * 3 + 2] * 3;
    const ax = positions[i0], ay = positions[i0 + 1], az = positions[i0 + 2];
    const bx = positions[i1], by = positions[i1 + 1], bz = positions[i1 + 2];
    const cx = positions[i2], cy = positions[i2 + 1], cz = positions[i2 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    buf.writeFloatLE(nx, offset); offset += 4;
    buf.writeFloatLE(ny, offset); offset += 4;
    buf.writeFloatLE(nz, offset); offset += 4;
    buf.writeFloatLE(ax, offset); offset += 4;
    buf.writeFloatLE(ay, offset); offset += 4;
    buf.writeFloatLE(az, offset); offset += 4;
    buf.writeFloatLE(bx, offset); offset += 4;
    buf.writeFloatLE(by, offset); offset += 4;
    buf.writeFloatLE(bz, offset); offset += 4;
    buf.writeFloatLE(cx, offset); offset += 4;
    buf.writeFloatLE(cy, offset); offset += 4;
    buf.writeFloatLE(cz, offset); offset += 4;
    buf.writeUInt16LE(0, offset); offset += 2;
  }
  return buf;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const kernel = await OcctKernel.init();
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
  prewarm();

  const ids: PartId[] = getActivePartIds(DEFAULT_CONFIG);
  const meshed: Record<string, { vertices: Float32Array; triangles: Uint32Array }> = {};

  for (const id of ids) {
    const t0 = performance.now();
    const built = buildPartById(DEFAULT_CONFIG, id);
    const shapeMesh = mesh(built.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
    const buf = toBufferGeometryData(shapeMesh);
    meshed[id] = { vertices: buf.position, triangles: buf.index };
    fs.writeFileSync(path.join(OUT_DIR, `${id}.stl`), toBinaryStl(buf.position, buf.index));
    console.log(
      `${id}: ${(built.volumeMm3 / 1000).toFixed(3)} cm³, tris=${buf.index.length / 3}, ` +
        `bbox=[${built.bbox.xMin.toFixed(1)}..${built.bbox.xMax.toFixed(1)}, ${built.bbox.yMin.toFixed(1)}..${built.bbox.yMax.toFixed(1)}, ${built.bbox.zMin.toFixed(2)}..${built.bbox.zMax.toFixed(2)}], ` +
        `${(performance.now() - t0).toFixed(0)} ms`
    );
  }

  const emblemParts = [
    {
      name: 'emblem_yellow_T1',
      materialName: 'T1_PLA_Yellow',
      colorHex: '#F4C032',
      vertices: meshed.emblem_yellow.vertices,
      triangles: meshed.emblem_yellow.triangles,
    },
    {
      name: 'emblem_red_T2',
      materialName: 'T2_PLA_Red',
      colorHex: '#E72F1D',
      vertices: meshed.emblem_red.vertices,
      triangles: meshed.emblem_red.triangles,
    },
    ...(meshed.emblem_orange
      ? [
          {
            name: 'emblem_orange_T3',
            materialName: 'T3_PLA_Orange',
            colorHex: '#F26B1D',
            vertices: meshed.emblem_orange.vertices,
            triangles: meshed.emblem_orange.triangles,
          },
        ]
      : []),
  ];
  const emblemBlob = await exportBambuMultiColor3MF(
    emblemParts,
    emblemParts.length === 3
      ? 'Hawthorne_Phoenix_Einstein_3Color'
      : 'Hawthorne_Phoenix_Einstein_2Color',
    [128, 128, 0],
    {
      printerProfile: DEFAULT_CONFIG.printerProfile,
      filamentMaterial: DEFAULT_CONFIG.filamentMaterial,
      layerHeightMm: DEFAULT_CONFIG.layerHeightMm,
    }
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'hawthorne_phoenix_einstein_P3C.3mf'),
    Buffer.from(await emblemBlob.arrayBuffer())
  );

  const swatchBlob = await exportBambuTwoColor3MF(
    [
      {
        name: 'test_swatch_yellow_T1',
        materialName: 'T1_PLA_Yellow',
        colorHex: '#F4C032',
        vertices: meshed.test_swatch_yellow.vertices,
        triangles: meshed.test_swatch_yellow.triangles,
      },
      {
        name: 'test_swatch_red_T2',
        materialName: 'T2_PLA_Red',
        colorHex: '#E72F1D',
        vertices: meshed.test_swatch_red.vertices,
        triangles: meshed.test_swatch_red.triangles,
      },
    ],
    'Hawthorne_Calibration_Swatch_2Color',
    [128, 128, 0],
    {
      printerProfile: DEFAULT_CONFIG.printerProfile,
      filamentMaterial: DEFAULT_CONFIG.filamentMaterial,
      layerHeightMm: DEFAULT_CONFIG.layerHeightMm,
    }
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'hawthorne_calibration_swatch_P3C.3mf'),
    Buffer.from(await swatchBlob.arrayBuffer())
  );
  console.log('Wrote 2-color .3mf files to', OUT_DIR);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
