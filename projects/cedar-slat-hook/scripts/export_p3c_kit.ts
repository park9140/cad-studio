import fs from 'node:fs';
import path from 'node:path';
import { OcctKernel } from 'occt-wasm';
import { exportSTL, mesh, OcctWasmAdapter, prewarm, registerKernel, unwrap } from 'brepjs';
import { buildMultiMaterial3MF, type ThreeMfMeshPart } from '@cad-studio/cad-core';
import { getBedJobs } from '../src/cad/assembly';
import { DEFAULT_CONFIG } from '../src/cad/params';
import { buildPartById, getActivePartIds, type PartId } from '../src/cad/parts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'exports', 'p3c_kit');

function transformVertices(
  verts: Float32Array | number[],
  pos: [number, number, number],
  rotZ = 0
): Float32Array {
  const out = new Float32Array(verts.length);
  const c = Math.cos(rotZ);
  const s = Math.sin(rotZ);
  for (let i = 0; i < verts.length; i += 3) {
    const x = verts[i];
    const y = verts[i + 1];
    const z = verts[i + 2];
    out[i] = x * c - y * s + pos[0];
    out[i + 1] = x * s + y * c + pos[1];
    out[i + 2] = z + pos[2];
  }
  return out;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const kernel = await OcctKernel.init();
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
  prewarm();

  const ids = getActivePartIds();
  const meshes: Record<string, { vertices: Float32Array | number[]; triangles: Uint32Array | number[] }> = {};

  for (const id of ids) {
    const built = buildPartById(DEFAULT_CONFIG, id);
    const stlBlob = unwrap(exportSTL(built.solid, { tolerance: 0.05, angularTolerance: 0.3, binary: true }));
    const stlBuf = Buffer.from(await stlBlob.arrayBuffer());
    fs.writeFileSync(path.join(OUT_DIR, `${id}.stl`), stlBuf);

    const m = mesh(built.solid, { tolerance: 0.06, angularTolerance: 0.3, cache: false });
    meshes[id] = { vertices: m.vertices, triangles: m.triangles };
    console.log(
      `Exported ${id}.stl (${(stlBuf.byteLength / 1024).toFixed(1)} KiB, vol=${(built.volumeMm3 / 1000).toFixed(2)} cm³, bbox=${JSON.stringify(built.bbox)})`
    );
  }

  const singleCfg = { ...DEFAULT_CONFIG, quantity: 1 };
  const batchJob = getBedJobs(singleCfg)[0];
  const couponJob = getBedJobs(DEFAULT_CONFIG)[1];

  const to3mfParts = (placements: typeof batchJob.placements): ThreeMfMeshPart[] =>
    placements.map((p) => {
      const m = meshes[p.partId as PartId];
      const rotZ = p.rotation?.[2] ?? 0;
      return {
        name: p.key,
        materialName: p.materialKey === 'rigid' ? 'T1_PETG_Orange' : 'T2_PETG_Black',
        colorHex: p.materialKey === 'rigid' ? '#FB7E1B' : '#1B1D22',
        vertices: transformVertices(m.vertices, p.position, rotZ),
        triangles: m.triangles,
      };
    });

  const kitBlob = await buildMultiMaterial3MF(
    to3mfParts(batchJob.placements),
    'Cedar_Slat_Toggle_Hook_1Set',
    [128, 128, 0],
    true
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'cedar_slat_hook_1set_P3C.3mf'),
    Buffer.from(await kitBlob.arrayBuffer())
  );

  const testBlob = await buildMultiMaterial3MF(
    to3mfParts(couponJob.placements),
    'Cedar_Slat_Toggle_Hook_Fit_Test',
    [128, 128, 0],
    true
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'cedar_slat_hook_fit_test_P3C.3mf'),
    Buffer.from(await testBlob.arrayBuffer())
  );

  console.log(`\nSaved STLs + 2 3MF plates to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
