import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OcctKernel } from 'occt-wasm';
import { mesh, OcctWasmAdapter, prewarm, registerKernel, toBufferGeometryData } from 'brepjs';
import { buildMultiMaterial3MF, type ThreeMfMeshPart } from '@cad-studio/cad-core';
import { DEFAULT_CONFIG } from '../src/cad/params';
import { buildPartById, type PartId } from '../src/cad/parts';
import { getBedJobs } from '../src/cad/assembly';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function toBinaryStl(positions: Float32Array, indices: Uint32Array): Buffer {
  const numTris = Math.floor(indices.length / 3);
  const buf = Buffer.allocUnsafe(84 + numTris * 50);
  buf.fill(0, 0, 80);
  buf.write('NuPhy Desk Kit B-Rep STL', 0, 'ascii');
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
  const kernel = await OcctKernel.init();
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
  prewarm();

  const isFlatDeck = process.argv.includes('--flat-deck');
  const isNoVeneer = process.argv.includes('--no-veneer');
  const activeConfig = {
    ...DEFAULT_CONFIG,
    ...(isFlatDeck ? { flatDeckPrintMode: 'flat-deck-supports' as const } : {}),
    ...(isNoVeneer ? { includeVeneerPockets: false } : {}),
  };

  const scratchDir =
    process.env.SLICE_INPUT_DIR || path.join(os.tmpdir(), 'nuphy-slice-inputs');
  const outDir =
    isFlatDeck && isNoVeneer
      ? scratchDir
      : path.join(
          ROOT_DIR,
          'exports',
          isFlatDeck ? 'keyboard_portions_flat_deck_P3C' : 'keyboard_portions_P3C'
        );
  const midProfileDir = path.join(ROOT_DIR, 'exports', 'validation_mid_profile');
  const locatingDir = path.join(ROOT_DIR, 'exports', 'validation_locating');
  fs.mkdirSync(outDir, { recursive: true });
  if (!isFlatDeck) {
    fs.mkdirSync(midProfileDir, { recursive: true });
    fs.mkdirSync(locatingDir, { recursive: true });
  }
  fs.mkdirSync(scratchDir, { recursive: true });

  for (const oldFile of [
    'tray_mouse_left.stl',
    'tray_mouse_right.stl',
    'nuphy_mouse_deck_P3C.3mf',
    'nuphy_kb_portions_packed_P3C.3mf',
  ]) {
    const p = path.join(outDir, oldFile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const partIds: PartId[] = isFlatDeck
    ? [
        'tray_left_cap',
        'tray_kb_left_front',
        'tray_kb_left_rear',
        'tray_kb_right_front',
        'tray_kb_right_rear',
        'tray_mouse_deck',
      ]
    : [
        'tray_left_cap',
        'tray_kb_left_front',
        'tray_kb_left_rear',
        'tray_kb_right_front',
        'tray_kb_right_rear',
        'tray_mouse_deck',
        'test_kb_mid_profile',
        'test_locating_male',
        'test_locating_female',
      ];

  const meshed: Record<string, { vertices: Float32Array; triangles: Uint32Array }> = {};
  for (const id of partIds) {
    const built = buildPartById(activeConfig, id);
    const shapeMesh = mesh(built.solid, { tolerance: 0.12, angularTolerance: 0.30, cache: false });
    const buf = toBufferGeometryData(shapeMesh);
    meshed[id] = { vertices: buf.position, triangles: buf.index };
    const stlDest =
      id === 'test_kb_mid_profile'
        ? path.join(midProfileDir, `${id}.stl`)
        : id === 'test_locating_male' || id === 'test_locating_female'
          ? path.join(locatingDir, `${id}.stl`)
          : path.join(outDir, `${id}.stl`);
    fs.writeFileSync(stlDest, toBinaryStl(buf.position, buf.index));
    const dx = (built.bbox.xMax - built.bbox.xMin).toFixed(2);
    const dy = (built.bbox.yMax - built.bbox.yMin).toFixed(2);
    const dz = (built.bbox.zMax - built.bbox.zMin).toFixed(2);
    console.log(`Exported ${path.basename(stlDest)} (${dx} x ${dy} x ${dz} mm, ${(built.volumeMm3 / 1000).toFixed(2)} cm^3)`);
  }

  if (!isFlatDeck) {
    const locBlob = await buildMultiMaterial3MF(
      [
        {
          name: 'test_locating_male',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_locating_male.vertices,
          triangles: meshed.test_locating_male.triangles,
          offset: [-19.2, -8.0, 0],
        },
        {
          name: 'test_locating_female',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_locating_female.vertices,
          triangles: meshed.test_locating_female.triangles,
          offset: [7.2, -24.0, 0],
        },
      ],
      'Test 3: 45-Deg Locating Pyramid Mating Pair',
      [128, 128, 0],
      true
    );
    const locInPath = path.join(scratchDir, 'locating_feature_test_input.3mf');
    fs.writeFileSync(locInPath, Buffer.from(await locBlob.arrayBuffer()));
    console.log(`Built ${locInPath}`);

    const midBuilt = buildPartById(activeConfig, 'test_kb_mid_profile');
    const midCx = -(midBuilt.bbox.xMax - midBuilt.bbox.xMin) * 0.5;
    const midCy = -(midBuilt.bbox.yMax - midBuilt.bbox.yMin) * 0.5;
    const midBlob = await buildMultiMaterial3MF(
      [
        {
          name: 'test_kb_mid_profile',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_kb_mid_profile.vertices,
          triangles: meshed.test_kb_mid_profile.triangles,
          offset: [midCx, midCy, 0],
        },
      ],
      'Test 5: Full Mid-Keyboard Wrap-Over Profile',
      [128, 128, 0],
      true
    );
    const midInPath = path.join(scratchDir, 'test_kb_mid_profile_input.3mf');
    fs.writeFileSync(midInPath, Buffer.from(await midBlob.arrayBuffer()));
    console.log(`Built ${midInPath}`);

    const combinedBlob = await buildMultiMaterial3MF(
      [
        {
          name: 'test_kb_mid_profile',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_kb_mid_profile.vertices,
          triangles: meshed.test_kb_mid_profile.triangles,
          offset: [-42.0, -101.6, 0],
        },
        {
          name: 'test_locating_male',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_locating_male.vertices,
          triangles: meshed.test_locating_male.triangles,
          offset: [0.0, -8.0, 0],
        },
        {
          name: 'test_locating_female',
          materialName: 'Bambu PLA Matte',
          colorHex: '#1B1D22',
          vertices: meshed.test_locating_female.vertices,
          triangles: meshed.test_locating_female.triangles,
          offset: [30.0, -24.0, 0],
        },
      ],
      'Combined: 45-Deg Locator Pair + Mid-Keyboard Wrap-Over Profile',
      [128, 128, 0],
      true
    );
    const combinedInPath = path.join(scratchDir, 'combined_locator_kb_test_input.3mf');
    fs.writeFileSync(combinedInPath, Buffer.from(await combinedBlob.arrayBuffer()));
    console.log(`Built ${combinedInPath}`);
  }

  const jobs = getBedJobs(activeConfig);
  for (const jobId of ['kb-bay-1plate', 'mouse-deck-1pc'] as const) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) throw new Error(`Missing bed job ${jobId}`);
    const parts: ThreeMfMeshPart[] = job.placements.map((pl) => ({
      name: pl.partId,
      materialName: 'Bambu PLA Matte',
      colorHex: '#1B1D22',
      vertices: meshed[pl.partId].vertices,
      triangles: meshed[pl.partId].triangles,
      offset: pl.position,
    }));
    const blob = await buildMultiMaterial3MF(parts, job.label, [128, 128, 0], true);
    const arrBuf = await blob.arrayBuffer();
    const outPath = path.join(scratchDir, `${jobId}_input.3mf`);
    fs.writeFileSync(outPath, Buffer.from(arrBuf));
    console.log(`Built ${outPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
