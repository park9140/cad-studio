import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG } from '../src/cad/params';
import {
  buildGlowforgeAllCutSvg,
  buildGlowforgeVeneerStripSvgs,
  buildGlowforgeVeneerSvg,
  computeVeneerTileLayout,
} from '../src/cad/veneerSvg';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'exports', 'veneer_135mm');

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const fn of fs.readdirSync(OUT_DIR)) {
    if (fn.includes('_kerf_') && fn.endsWith('.svg')) {
      fs.unlinkSync(path.join(OUT_DIR, fn));
    }
  }

  const all4Path = path.join(OUT_DIR, 'nuphy_veneer_all4_cut.svg');
  fs.writeFileSync(all4Path, buildGlowforgeAllCutSvg(DEFAULT_CONFIG), 'utf-8');
  console.log(`Exported ${path.relative(ROOT_DIR, all4Path)}`);

  const strips = buildGlowforgeVeneerStripSvgs(DEFAULT_CONFIG);
  for (const strip of strips) {
    const p = path.join(OUT_DIR, strip.filename);
    fs.writeFileSync(p, strip.svg, 'utf-8');
    console.log(`Exported ${path.relative(ROOT_DIR, p)} (${strip.title})`);
  }

  const combinedName = `all_strips_combined_kerf_${DEFAULT_CONFIG.laserKerfMm.toFixed(2)}mm.svg`;
  const combinedPath = path.join(OUT_DIR, combinedName);
  fs.writeFileSync(combinedPath, buildGlowforgeVeneerSvg(DEFAULT_CONFIG), 'utf-8');
  console.log(`Exported ${path.relative(ROOT_DIR, combinedPath)}`);

  const plan = computeVeneerTileLayout(DEFAULT_CONFIG);
  for (const t of [...plan.mouseTiles, ...plan.wristTiles]) {
    console.log(
      `  Tile ${t.id}: cut=${t.cutWidthMm.toFixed(2)}x${t.cutHeightMm.toFixed(2)} mm (nom=${t.nomWidthMm.toFixed(2)}x${t.nomHeightMm.toFixed(2)} mm), r=[${t.rTL.toFixed(2)},${t.rTR.toFixed(2)},${t.rBR.toFixed(2)},${t.rBL.toFixed(2)}]`
    );
  }
}

main();
