import { computeDerivedSpecs, type NuphyDeskKitConfig, TRAY_LAYOUT_CONSTANTS } from './params';

function roundedSideRectPathD(
  x: number,
  y: number,
  w: number,
  h: number,
  rTL: number,
  rTR: number,
  rBR: number,
  rBL: number
): string {
  const clamp = (r: number) => (r > 0.001 ? Math.min(r, w * 0.49, h * 0.49) : 0);
  const rtl = clamp(rTL);
  const rtr = clamp(rTR);
  const rbr = clamp(rBR);
  const rbl = clamp(rBL);

  const cmds: string[] = [`M ${(x + rtl).toFixed(3)} ${y.toFixed(3)}`];
  cmds.push(`H ${(x + w - rtr).toFixed(3)}`);
  if (rtr > 0) {
    cmds.push(`A ${rtr.toFixed(3)} ${rtr.toFixed(3)} 0 0 1 ${(x + w).toFixed(3)} ${(y + rtr).toFixed(3)}`);
  }
  cmds.push(`V ${(y + h - rbr).toFixed(3)}`);
  if (rbr > 0) {
    cmds.push(`A ${rbr.toFixed(3)} ${rbr.toFixed(3)} 0 0 1 ${(x + w - rbr).toFixed(3)} ${(y + h).toFixed(3)}`);
  }
  cmds.push(`H ${(x + rbl).toFixed(3)}`);
  if (rbl > 0) {
    cmds.push(`A ${rbl.toFixed(3)} ${rbl.toFixed(3)} 0 0 1 ${x.toFixed(3)} ${(y + h - rbl).toFixed(3)}`);
  }
  cmds.push(`V ${(y + rtl).toFixed(3)}`);
  if (rtl > 0) {
    cmds.push(`A ${rtl.toFixed(3)} ${rtl.toFixed(3)} 0 0 1 ${(x + rtl).toFixed(3)} ${y.toFixed(3)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

function roundedRectPathD(x: number, y: number, w: number, h: number, r: number): string {
  return roundedSideRectPathD(x, y, w, h, r, r, r, r);
}

function continuousLVeneerPathD(
  x0: number,
  y0: number,
  wristW: number,
  wristH: number,
  mouseW: number,
  mouseH: number,
  r: number
): string {
  // L-shape in top-down SVG coords: Y down, so bottom-left arm is wrist rest and full right arm is mouse pad.
  const xStep = x0 + wristW;
  const xRight = x0 + wristW + mouseW;
  const yBot = y0 + mouseH;
  const yWristTop = yBot - wristH;
  const rad = Math.min(r, wristH * 0.4, mouseW * 0.25);

  return [
    `M ${(xStep + rad).toFixed(3)} ${y0.toFixed(3)}`,
    `H ${(xRight - rad).toFixed(3)}`,
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 1 ${xRight.toFixed(3)} ${(y0 + rad).toFixed(3)}`,
    `V ${(yBot - rad).toFixed(3)}`,
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 1 ${(xRight - rad).toFixed(3)} ${yBot.toFixed(3)}`,
    `H ${(x0 + rad).toFixed(3)}`,
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 1 ${x0.toFixed(3)} ${(yBot - rad).toFixed(3)}`,
    `V ${(yWristTop + rad).toFixed(3)}`,
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 1 ${(x0 + rad).toFixed(3)} ${yWristTop.toFixed(3)}`,
    `H ${(xStep - rad).toFixed(3)}`,
    // Inner concave corner arc sweeping into mouse deck left vertical edge
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 0 ${xStep.toFixed(3)} ${(yWristTop - rad).toFixed(3)}`,
    `V ${(y0 + rad).toFixed(3)}`,
    `A ${rad.toFixed(3)} ${rad.toFixed(3)} 0 0 1 ${(xStep + rad).toFixed(3)} ${y0.toFixed(3)}`,
    'Z',
  ].join(' ');
}

export interface VeneerTileSpec {
  id: string;
  area: 'wrist' | 'mouse';
  label: string;
  seamHint: string;
  col: number;
  row: number;
  cols: number;
  rows: number;
  nomWidthMm: number;
  nomHeightMm: number;
  cutWidthMm: number;
  cutHeightMm: number;
  rTL: number;
  rTR: number;
  rBR: number;
  rBL: number;
}

export interface VeneerStripPlacement {
  tile: VeneerTileSpec;
  x: number;
  y: number;
}

export interface VeneerStripSheet {
  stripIndex: number;
  slug: string;
  title: string;
  stripLengthMm: number;
  stripWidthMm: number;
  placements: VeneerStripPlacement[];
  usedWidthMm: number;
  usedHeightMm: number;
}

export interface VeneerTileLayoutPlan {
  wristTiles: VeneerTileSpec[];
  mouseTiles: VeneerTileSpec[];
  strips: VeneerStripSheet[];
  stockMarginMm: number;
  partGapMm: number;
  stripLengthMm: number;
  stripWidthMm: number;
}

function buildAreaTiles(
  area: 'wrist' | 'mouse',
  areaTitle: string,
  nomW: number,
  nomH: number,
  kerf: number,
  cutRadius: number,
  usableW: number,
  usableH: number,
  autoSplit: boolean
): VeneerTileSpec[] {
  const cols = autoSplit ? Math.max(1, Math.ceil((nomW + kerf) / usableW)) : 1;
  const rows = autoSplit ? Math.max(1, Math.ceil((nomH + kerf) / usableH)) : 1;
  const tileNomW = Number((nomW / cols).toFixed(3));
  const tileNomH = Number((nomH / rows).toFixed(3));
  const cutWidthMm = Number((tileNomW + kerf).toFixed(3));
  const cutHeightMm = Number((tileNomH + kerf).toFixed(3));

  const tiles: VeneerTileSpec[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const rTL = row === 0 && col === 0 ? cutRadius : 0;
      const rTR = row === 0 && col === cols - 1 ? cutRadius : 0;
      const rBR = row === rows - 1 && col === cols - 1 ? cutRadius : 0;
      const rBL = row === rows - 1 && col === 0 ? cutRadius : 0;

      const rowTag = rows === 1 ? '' : rows === 2 ? (row === 0 ? 'Top' : 'Bottom') : `Row ${row + 1}`;
      const colTag = cols === 1 ? '' : cols === 2 ? (col === 0 ? 'Left' : 'Right') : `Col ${col + 1}`;
      const posSuffix = [rowTag, colTag].filter(Boolean).join(' ');
      const label = posSuffix ? `${areaTitle} — ${posSuffix}` : areaTitle;

      const seamParts: string[] = [];
      if (row > 0) seamParts.push('↑ TOP BUTT SEAM');
      if (row < rows - 1) seamParts.push('↓ BOTTOM BUTT SEAM');
      if (col > 0) seamParts.push('← LEFT BUTT SEAM');
      if (col < cols - 1) seamParts.push('→ RIGHT BUTT SEAM');

      tiles.push({
        id: `${area}_r${row}_c${col}`,
        area,
        label,
        seamHint: seamParts.length > 0 ? seamParts.join(' | ') : 'Single-piece full pocket',
        col,
        row,
        cols,
        rows,
        nomWidthMm: tileNomW,
        nomHeightMm: tileNomH,
        cutWidthMm,
        cutHeightMm,
        rTL,
        rTR,
        rBR,
        rBL,
      });
    }
  }
  return tiles;
}

export interface CalibratedVeneerTargets {
  wristNomW: number;
  wristNomH: number;
  mouseNomW: number;
  mouseNomH: number;
  shrinkFactor: number;
  wallInsetMm: number;
}

export function computeCalibratedVeneerTargets(
  config: NuphyDeskKitConfig
): CalibratedVeneerTargets {
  const specs = computeDerivedSpecs(config);
  const shrinkFactor = 1 - config.printedTrayShrinkagePct / 100;
  const wallInsetMm = config.veneerPocketWallInsetMm;
  // CAD pockets in parts.ts have +0.40 mm Y allowance (localPocket height = trueSurface + 0.4) and +0.00 mm X allowance.
  const wristNomW = Number((specs.wristPocketWidthMm * shrinkFactor - wallInsetMm).toFixed(3));
  const wristNomH = Number(((specs.wristTrueSurfaceDepthMm + 0.4) * shrinkFactor - wallInsetMm).toFixed(3));
  const mouseNomW = Number((specs.mouseAreaWidthMm * shrinkFactor - wallInsetMm).toFixed(3));
  const mouseNomH = Number(((specs.mouseTrueSurfaceHeightMm + 0.4) * shrinkFactor - wallInsetMm).toFixed(3));
  return { wristNomW, wristNomH, mouseNomW, mouseNomH, shrinkFactor, wallInsetMm };
}

export function computeVeneerTileLayout(config: NuphyDeskKitConfig): VeneerTileLayoutPlan {
  const targets = computeCalibratedVeneerTargets(config);
  const kerf = config.laserKerfMm;
  const cutRadius = config.veneerCornerRadiusMm + kerf * 0.5;
  const stripLengthMm = Math.max(150, config.veneerStripLengthMm);
  const stripWidthMm = Math.max(80, config.veneerStripWidthMm);
  const stockMarginMm = 3.0;
  const partGapMm = 6.0;
  const usableW = Math.max(20, stripLengthMm - stockMarginMm * 2);
  const usableH = Math.max(20, stripWidthMm - stockMarginMm * 2);
  const autoSplit = config.veneerLayout === 'strip-135mm';

  const mouseTiles = buildAreaTiles(
    'mouse',
    '4:3 Mouse Pad',
    targets.mouseNomW,
    targets.mouseNomH,
    kerf,
    cutRadius,
    usableW,
    usableH,
    autoSplit
  );
  const wristTiles = buildAreaTiles(
    'wrist',
    'Wrist Rest',
    targets.wristNomW,
    targets.wristNomH,
    kerf,
    cutRadius,
    usableW,
    usableH,
    autoSplit
  );

  // Shelf-pack mouse tiles first, then wrist tiles, keeping grain aligned along the long X axis.
  const allTiles = [...mouseTiles, ...wristTiles];
  interface MutableStrip {
    placements: VeneerStripPlacement[];
    shelfY: number;
    shelfH: number;
    cursorX: number;
    maxX: number;
    maxY: number;
  }

  const packed: MutableStrip[] = [];
  const startStrip = (): MutableStrip => {
    const s: MutableStrip = {
      placements: [],
      shelfY: stockMarginMm,
      shelfH: 0,
      cursorX: stockMarginMm,
      maxX: stockMarginMm,
      maxY: stockMarginMm,
    };
    packed.push(s);
    return s;
  };

  let cur = startStrip();
  for (const tile of allTiles) {
    const fitsCurrentShelf =
      cur.cursorX + tile.cutWidthMm <= stripLengthMm - stockMarginMm + 1e-6 &&
      cur.shelfY + Math.max(cur.shelfH, tile.cutHeightMm) <= stripWidthMm - stockMarginMm + 1e-6;

    if (fitsCurrentShelf) {
      cur.placements.push({ tile, x: Number(cur.cursorX.toFixed(3)), y: Number(cur.shelfY.toFixed(3)) });
      cur.maxX = Math.max(cur.maxX, cur.cursorX + tile.cutWidthMm);
      cur.shelfH = Math.max(cur.shelfH, tile.cutHeightMm);
      cur.maxY = Math.max(cur.maxY, cur.shelfY + tile.cutHeightMm);
      cur.cursorX += tile.cutWidthMm + partGapMm;
      continue;
    }

    const nextShelfY = cur.placements.length === 0 ? stockMarginMm : cur.shelfY + cur.shelfH + partGapMm;
    const fitsNextShelf =
      stockMarginMm + tile.cutWidthMm <= stripLengthMm - stockMarginMm + 1e-6 &&
      nextShelfY + tile.cutHeightMm <= stripWidthMm - stockMarginMm + 1e-6;

    if (fitsNextShelf) {
      cur.shelfY = nextShelfY;
      cur.shelfH = tile.cutHeightMm;
      cur.cursorX = stockMarginMm + tile.cutWidthMm + partGapMm;
      cur.placements.push({ tile, x: stockMarginMm, y: Number(nextShelfY.toFixed(3)) });
      cur.maxX = Math.max(cur.maxX, stockMarginMm + tile.cutWidthMm);
      cur.maxY = Math.max(cur.maxY, nextShelfY + tile.cutHeightMm);
      continue;
    }

    cur = startStrip();
    cur.placements.push({ tile, x: stockMarginMm, y: stockMarginMm });
    cur.shelfH = tile.cutHeightMm;
    cur.cursorX = stockMarginMm + tile.cutWidthMm + partGapMm;
    cur.maxX = stockMarginMm + tile.cutWidthMm;
    cur.maxY = stockMarginMm + tile.cutHeightMm;
  }

  const strips: VeneerStripSheet[] = packed.map((s, idx) => {
    const stripIndex = idx + 1;
    const title = s.placements.map((p) => p.tile.label).join(' + ');
    let slug = `strip${stripIndex}_veneer`;
    if (s.placements.length === 1 && s.placements[0].tile.area === 'mouse') {
      const t = s.placements[0].tile;
      slug =
        t.rows === 2 && t.cols === 1
          ? `strip${stripIndex}_mouse_${t.row === 0 ? 'top' : 'bottom'}`
          : `strip${stripIndex}_mouse_r${t.row + 1}_c${t.col + 1}`;
    } else if (s.placements.every((p) => p.tile.area === 'wrist')) {
      slug = `strip${stripIndex}_wrist_halves`;
    } else if (s.placements.every((p) => p.tile.area === 'mouse')) {
      slug = `strip${stripIndex}_mouse_tiles`;
    }
    return {
      stripIndex,
      slug,
      title,
      stripLengthMm,
      stripWidthMm,
      placements: s.placements,
      usedWidthMm: Number((s.maxX - stockMarginMm).toFixed(2)),
      usedHeightMm: Number((s.maxY - stockMarginMm).toFixed(2)),
    };
  });

  return {
    wristTiles,
    mouseTiles,
    strips,
    stockMarginMm,
    partGapMm,
    stripLengthMm,
    stripWidthMm,
  };
}

export interface VeneerSvgSummary {
  sheetWidthMm: number;
  sheetHeightMm: number;
  wristCutWidthMm: number;
  wristCutDepthMm: number;
  mouseCutWidthMm: number;
  mouseCutHeightMm: number;
  kerfMm: number;
  layout: NuphyDeskKitConfig['veneerLayout'];
  stripCount: number;
  stripLengthMm: number;
  stripWidthMm: number;
  tileCount: number;
  maxCutWidthMm: number;
  maxCutHeightMm: number;
}

export function getVeneerSvgSummary(config: NuphyDeskKitConfig): VeneerSvgSummary {
  const specs = computeDerivedSpecs(config);
  const targets = computeCalibratedVeneerTargets(config);
  const kerf = config.laserKerfMm;
  const wristCutWidthMm = Number((targets.wristNomW + kerf).toFixed(3));
  const wristCutDepthMm = Number((targets.wristNomH + kerf).toFixed(3));
  const mouseCutWidthMm = Number((targets.mouseNomW + kerf).toFixed(3));
  const mouseCutHeightMm = Number((targets.mouseNomH + kerf).toFixed(3));
  const plan = computeVeneerTileLayout(config);
  const allTiles = [...plan.wristTiles, ...plan.mouseTiles];
  const maxCutWidthMm = Math.max(...allTiles.map((t) => t.cutWidthMm));
  const maxCutHeightMm = Math.max(...allTiles.map((t) => t.cutHeightMm));

  const pad = 10;
  if (config.veneerLayout === 'strip-135mm') {
    const stripGap = 12;
    return {
      sheetWidthMm: Number((plan.stripLengthMm + pad * 2).toFixed(2)),
      sheetHeightMm: Number(
        (plan.strips.length * plan.stripWidthMm + Math.max(0, plan.strips.length - 1) * stripGap + pad * 2).toFixed(2)
      ),
      wristCutWidthMm,
      wristCutDepthMm,
      mouseCutWidthMm,
      mouseCutHeightMm,
      kerfMm: kerf,
      layout: config.veneerLayout,
      stripCount: plan.strips.length,
      stripLengthMm: plan.stripLengthMm,
      stripWidthMm: plan.stripWidthMm,
      tileCount: allTiles.length,
      maxCutWidthMm,
      maxCutHeightMm,
    };
  }

  if (config.veneerLayout === 'split-2pc') {
    return {
      sheetWidthMm: Number((Math.max(wristCutWidthMm, mouseCutWidthMm) + pad * 2).toFixed(2)),
      sheetHeightMm: Number((wristCutDepthMm + 8 + mouseCutHeightMm + pad * 2).toFixed(2)),
      wristCutWidthMm,
      wristCutDepthMm,
      mouseCutWidthMm,
      mouseCutHeightMm,
      kerfMm: kerf,
      layout: config.veneerLayout,
      stripCount: 1,
      stripLengthMm: plan.stripLengthMm,
      stripWidthMm: plan.stripWidthMm,
      tileCount: 2,
      maxCutWidthMm: Math.max(wristCutWidthMm, mouseCutWidthMm),
      maxCutHeightMm: Math.max(wristCutDepthMm, mouseCutHeightMm),
    };
  }

  return {
    sheetWidthMm: Number((wristCutWidthMm + mouseCutWidthMm + 12 + pad * 2).toFixed(2)),
    sheetHeightMm: Number((mouseCutHeightMm + pad * 2).toFixed(2)),
    wristCutWidthMm,
    wristCutDepthMm,
    mouseCutWidthMm,
    mouseCutHeightMm,
    kerfMm: kerf,
    layout: config.veneerLayout,
    stripCount: 1,
    stripLengthMm: plan.stripLengthMm,
    stripWidthMm: plan.stripWidthMm,
    tileCount: 1,
    maxCutWidthMm: Number((specs.kbSlotWidthMm + TRAY_LAYOUT_CONSTANTS.rightDividerWidthMm + mouseCutWidthMm).toFixed(2)),
    maxCutHeightMm: mouseCutHeightMm,
  };
}

function renderStripGroup(
  strip: VeneerStripSheet,
  offsetX: number,
  offsetY: number,
  kerfMm: number
): { cuts: string; guides: string; labels: string } {
  const cuts = strip.placements
    .map(({ tile, x, y }) => {
      const px = offsetX + x;
      const py = offsetY + y;
      const d = roundedSideRectPathD(
        px,
        py,
        tile.cutWidthMm,
        tile.cutHeightMm,
        tile.rTL,
        tile.rTR,
        tile.rBR,
        tile.rBL
      );
      return `    <path id="strip${strip.stripIndex}_${tile.id}" d="${d}" />`;
    })
    .join('\n');

  const guides = `    <rect id="strip${strip.stripIndex}-stock-outline" x="${(offsetX + 0.25).toFixed(2)}" y="${(offsetY + 0.25).toFixed(2)}" width="${(strip.stripLengthMm - 0.5).toFixed(2)}" height="${(strip.stripWidthMm - 0.5).toFixed(2)}" stroke-dasharray="4 3" />`;

  const tileLabels = strip.placements
    .map(({ tile, x, y }) => {
      const tx = offsetX + x + 6;
      const ty = offsetY + y + 11;
      const textLine1 = `${tile.label} | Cut ${tile.cutWidthMm.toFixed(2)} x ${tile.cutHeightMm.toFixed(2)} mm (Nom ${tile.nomWidthMm.toFixed(2)} x ${tile.nomHeightMm.toFixed(2)}, Kerf +${kerfMm.toFixed(2)})`;
      const textLine2 = `← Wood Grain → | ${tile.seamHint}`;
      return [
        `    <text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}">${textLine1}</text>`,
        `    <text x="${tx.toFixed(2)}" y="${(ty + 6.5).toFixed(2)}">${textLine2}</text>`,
      ].join('\n');
    })
    .join('\n');

  const headerY = offsetY + strip.stripWidthMm - 4.2;
  const headerLabel = `    <text x="${(offsetX + 6).toFixed(2)}" y="${headerY.toFixed(2)}">Strip ${strip.stripIndex} Stock: ${strip.stripLengthMm.toFixed(1)} x ${strip.stripWidthMm.toFixed(1)} mm | Used ${strip.usedWidthMm.toFixed(1)} x ${strip.usedHeightMm.toFixed(1)} mm</text>`;

  return {
    cuts,
    guides,
    labels: `${tileLabels}\n${headerLabel}`,
  };
}

export interface GlowforgeStripSvgFile {
  stripIndex: number;
  filename: string;
  title: string;
  svg: string;
}

export function buildGlowforgeVeneerStripSvgs(config: NuphyDeskKitConfig): GlowforgeStripSvgFile[] {
  if (config.veneerLayout !== 'strip-135mm') {
    return [
      {
        stripIndex: 1,
        filename: `veneer_inlay_${config.veneerLayout}_kerf_${config.laserKerfMm.toFixed(2)}mm.svg`,
        title: `Veneer Inlay (${config.veneerLayout})`,
        svg: buildGlowforgeVeneerSvg(config),
      },
    ];
  }

  const plan = computeVeneerTileLayout(config);
  const kerfHalf = config.laserKerfMm * 0.5;
  return plan.strips.map((strip) => {
    const rendered = renderStripGroup(strip, 0, 0, config.laserKerfMm);
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${strip.stripLengthMm.toFixed(2)}mm" height="${strip.stripWidthMm.toFixed(2)}mm" viewBox="0 0 ${strip.stripLengthMm.toFixed(2)} ${strip.stripWidthMm.toFixed(2)}">
  <!-- BrickForge NuPhy Air75 V2 Veneer ${strip.title} | Kerf +${config.laserKerfMm.toFixed(2)} mm (+${kerfHalf.toFixed(3)} mm/edge) -->
  <!-- Set #FF0000 to CUT, set #0000FF stock outline & labels to IGNORE in Glowforge UI -->
  <g id="glowforge-cut" fill="none" stroke="#FF0000" stroke-width="0.1">
${rendered.cuts}
  </g>
  <g id="stock-boundary-guide" fill="none" stroke="#0000FF" stroke-width="0.25">
${rendered.guides}
  </g>
  <g id="reference-labels" fill="#0000FF" font-family="sans-serif" font-size="3.8">
${rendered.labels}
  </g>
</svg>
`;
    return {
      stripIndex: strip.stripIndex,
      filename: `${strip.slug}_kerf_${config.laserKerfMm.toFixed(2)}mm.svg`,
      title: `Strip ${strip.stripIndex}: ${strip.title}`,
      svg,
    };
  });
}

export function buildGlowforgeVeneerSvg(config: NuphyDeskKitConfig): string {
  const specs = computeDerivedSpecs(config);
  const targets = computeCalibratedVeneerTargets(config);
  const summary = getVeneerSvgSummary(config);
  const kerfHalf = config.laserKerfMm * 0.5;
  const cutRadius = config.veneerCornerRadiusMm + kerfHalf;
  const pad = 10;

  if (config.veneerLayout === 'strip-135mm') {
    const plan = computeVeneerTileLayout(config);
    const stripGap = 12;
    const allCuts: string[] = [];
    const allGuides: string[] = [];
    const allLabels: string[] = [];

    for (let i = 0; i < plan.strips.length; i++) {
      const strip = plan.strips[i];
      const oy = pad + i * (plan.stripWidthMm + stripGap);
      const rendered = renderStripGroup(strip, pad, oy, config.laserKerfMm);
      allCuts.push(rendered.cuts);
      allGuides.push(rendered.guides);
      allLabels.push(rendered.labels);
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${summary.sheetWidthMm}mm" height="${summary.sheetHeightMm}mm" viewBox="0 0 ${summary.sheetWidthMm} ${summary.sheetHeightMm}">
  <!-- BrickForge NuPhy Air75 V2 Veneer Auto-Split (${plan.strips.length} Strips x ${plan.stripLengthMm.toFixed(1)} x ${plan.stripWidthMm.toFixed(1)} mm) | Kerf +${config.laserKerfMm.toFixed(2)} mm (+${kerfHalf.toFixed(3)} mm/edge) -->
  <!-- Set #FF0000 to CUT, set #0000FF stock outlines & labels to IGNORE in Glowforge UI (or export per-strip SVGs individually) -->
  <g id="glowforge-cut" fill="none" stroke="#FF0000" stroke-width="0.1">
${allCuts.join('\n')}
  </g>
  <g id="stock-boundary-guide" fill="none" stroke="#0000FF" stroke-width="0.25">
${allGuides.join('\n')}
  </g>
  <g id="reference-labels" fill="#0000FF" font-family="sans-serif" font-size="3.8">
${allLabels.join('\n')}
  </g>
</svg>
`;
  }

  if (config.veneerLayout === 'split-2pc') {
    const wristPath = roundedRectPathD(
      pad,
      pad,
      summary.wristCutWidthMm,
      summary.wristCutDepthMm,
      cutRadius
    );
    const mouseY = pad + summary.wristCutDepthMm + 8;
    const mousePath = roundedRectPathD(
      pad,
      mouseY,
      summary.mouseCutWidthMm,
      summary.mouseCutHeightMm,
      cutRadius
    );

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${summary.sheetWidthMm}mm" height="${summary.sheetHeightMm}mm" viewBox="0 0 ${summary.sheetWidthMm} ${summary.sheetHeightMm}">
  <!-- BrickForge NuPhy Air75 V2 Veneer Cutout | Kerf Compensated (+${config.laserKerfMm.toFixed(2)} mm total = +${kerfHalf.toFixed(3)} mm/edge) -->
  <!-- Set Glowforge UI stroke #FF0000 to CUT, ignore #0000FF reference text -->
  <g id="glowforge-cut" fill="none" stroke="#FF0000" stroke-width="0.1">
    <path id="wrist-rest-veneer" d="${wristPath}" />
    <path id="mouse-surface-veneer" d="${mousePath}" />
  </g>
  <g id="reference-labels" fill="#0000FF" font-family="sans-serif" font-size="4.5">
    <text x="${pad + 6}" y="${pad + 12}">Wrist Rest Veneer — Target ${targets.wristNomW.toFixed(2)} x ${targets.wristNomH.toFixed(2)} mm | Cut ${summary.wristCutWidthMm.toFixed(2)} x ${summary.wristCutDepthMm.toFixed(2)} mm (Kerf +${config.laserKerfMm.toFixed(2)} mm)</text>
    <text x="${pad + 6}" y="${mouseY + 14}">4:3 Mouse Area Veneer — Target ${targets.mouseNomW.toFixed(2)} x ${targets.mouseNomH.toFixed(2)} mm | Cut ${summary.mouseCutWidthMm.toFixed(2)} x ${summary.mouseCutHeightMm.toFixed(2)} mm (Kerf +${config.laserKerfMm.toFixed(2)} mm)</text>
  </g>
</svg>
`;
  }

  const wristSpanToSeam =
    (specs.kbSlotWidthMm + TRAY_LAYOUT_CONSTANTS.rightDividerWidthMm) * targets.shrinkFactor -
    targets.wallInsetMm;
  const lPath = continuousLVeneerPathD(
    pad,
    pad,
    wristSpanToSeam + config.laserKerfMm,
    summary.wristCutDepthMm,
    summary.mouseCutWidthMm,
    summary.mouseCutHeightMm,
    cutRadius
  );
  const wSvg = Number((wristSpanToSeam + summary.mouseCutWidthMm + config.laserKerfMm + pad * 2).toFixed(2));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${wSvg}mm" height="${summary.sheetHeightMm}mm" viewBox="0 0 ${wSvg} ${summary.sheetHeightMm}">
  <!-- BrickForge Continuous L Veneer Cutout | Kerf Compensated (+${config.laserKerfMm.toFixed(2)} mm) -->
  <g id="glowforge-cut" fill="none" stroke="#FF0000" stroke-width="0.1">
    <path id="continuous-l-veneer" d="${lPath}" />
  </g>
  <g id="reference-labels" fill="#0000FF" font-family="sans-serif" font-size="4.5">
    <text x="${pad + 10}" y="${pad + summary.mouseCutHeightMm - 10}">Continuous L Veneer — 4:3 Sloped Mouse (${summary.mouseCutWidthMm.toFixed(2)} x ${summary.mouseCutHeightMm.toFixed(2)} mm) + Wrist Rest | Kerf +${config.laserKerfMm.toFixed(2)} mm</text>
  </g>
</svg>
`;
}

/**
 * Clean single-upload multi-object SVG for the Glowforge App:
 * zero <text> tags or #0000FF frames, distinct stroke colors per strip group (#FF0000, #CC0088, #008800, ...).
 */
export function buildGlowforgeAllCutSvg(config: NuphyDeskKitConfig): string {
  const specs = computeDerivedSpecs(config);
  const targets = computeCalibratedVeneerTargets(config);
  const summary = getVeneerSvgSummary(config);
  const kerfHalf = config.laserKerfMm * 0.5;
  const cutRadius = config.veneerCornerRadiusMm + kerfHalf;
  const pad = 2.0;

  if (config.veneerLayout !== 'strip-135mm') {
    if (config.veneerLayout === 'split-2pc') {
      const wristPath = roundedRectPathD(
        pad,
        pad,
        summary.wristCutWidthMm,
        summary.wristCutDepthMm,
        cutRadius
      );
      const mouseY = pad + summary.wristCutDepthMm + 8.0;
      const mousePath = roundedRectPathD(
        pad,
        mouseY,
        summary.mouseCutWidthMm,
        summary.mouseCutHeightMm,
        cutRadius
      );
      const w = Number((Math.max(summary.wristCutWidthMm, summary.mouseCutWidthMm) + pad * 2).toFixed(2));
      const h = Number((mouseY + summary.mouseCutHeightMm + pad).toFixed(2));
      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}">
  <g id="wrist-rest-veneer" fill="none" stroke="#FF0000" stroke-width="0.1">
    <path id="wrist_rest" d="${wristPath}" />
  </g>
  <g id="mouse-surface-veneer" fill="none" stroke="#CC0088" stroke-width="0.1">
    <path id="mouse_surface" d="${mousePath}" />
  </g>
</svg>
`;
    }
    const wristSpanToSeam =
      (specs.kbSlotWidthMm + TRAY_LAYOUT_CONSTANTS.rightDividerWidthMm) * targets.shrinkFactor -
      targets.wallInsetMm;
    const lPath = continuousLVeneerPathD(
      pad,
      pad,
      wristSpanToSeam + config.laserKerfMm,
      summary.wristCutDepthMm,
      summary.mouseCutWidthMm,
      summary.mouseCutHeightMm,
      cutRadius
    );
    const w = Number((wristSpanToSeam + summary.mouseCutWidthMm + config.laserKerfMm + pad * 2).toFixed(2));
    const h = Number((summary.mouseCutHeightMm + pad * 2).toFixed(2));
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(2)}mm" height="${h.toFixed(2)}mm" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}">
  <g id="continuous-l-veneer" fill="none" stroke="#FF0000" stroke-width="0.1">
    <path id="continuous_l" d="${lPath}" />
  </g>
</svg>
`;
  }

  const plan = computeVeneerTileLayout(config);
  const palette = ['#FF0000', '#CC0088', '#008800', '#0066CC', '#CC6600'];
  const mouseStrips = plan.strips.filter((s) => s.placements.every((p) => p.tile.area === 'mouse'));
  const otherStrips = plan.strips.filter((s) => !s.placements.every((p) => p.tile.area === 'mouse'));
  const colGap = 8.0;
  const rowGap = 6.0;

  const groups: string[] = [];
  let maxX = pad;
  let maxY = pad;
  let colorIdx = 0;

  // Column 1: mouse strips stacked vertically
  let col1W = 0;
  let cursorY = pad;
  for (const strip of mouseStrips) {
    const color = palette[colorIdx++ % palette.length];
    let stripMaxH = 0;
    const paths = strip.placements.map(({ tile, x, y }) => {
      const localX = pad + (x - plan.stockMarginMm);
      const localY = cursorY + (y - plan.stockMarginMm);
      col1W = Math.max(col1W, localX + tile.cutWidthMm - pad);
      stripMaxH = Math.max(stripMaxH, y - plan.stockMarginMm + tile.cutHeightMm);
      maxX = Math.max(maxX, localX + tile.cutWidthMm);
      maxY = Math.max(maxY, localY + tile.cutHeightMm);
      const d = roundedSideRectPathD(
        localX,
        localY,
        tile.cutWidthMm,
        tile.cutHeightMm,
        tile.rTL,
        tile.rTR,
        tile.rBR,
        tile.rBL
      );
      return `    <path id="${tile.id}" d="${d}" />`;
    });
    groups.push(`  <g id="${strip.slug}" fill="none" stroke="${color}" stroke-width="0.1">\n${paths.join('\n')}\n  </g>`);
    cursorY += stripMaxH + rowGap;
  }

  // Column 2: wrist halves (and any mixed strips) stacked vertically to the right
  const col2X = col1W > 0 ? pad + col1W + colGap : pad;
  cursorY = pad;
  for (const strip of otherStrips) {
    const color = palette[colorIdx++ % palette.length];
    let stripMaxH = 0;
    const paths = strip.placements.map(({ tile, x, y }) => {
      const localX = col2X + (x - plan.stockMarginMm);
      const localY = cursorY + (y - plan.stockMarginMm);
      stripMaxH = Math.max(stripMaxH, y - plan.stockMarginMm + tile.cutHeightMm);
      maxX = Math.max(maxX, localX + tile.cutWidthMm);
      maxY = Math.max(maxY, localY + tile.cutHeightMm);
      const d = roundedSideRectPathD(
        localX,
        localY,
        tile.cutWidthMm,
        tile.cutHeightMm,
        tile.rTL,
        tile.rTR,
        tile.rBR,
        tile.rBL
      );
      return `    <path id="${tile.id}" d="${d}" />`;
    });
    groups.push(`  <g id="${strip.slug}" fill="none" stroke="${color}" stroke-width="0.1">\n${paths.join('\n')}\n  </g>`);
    cursorY += stripMaxH + rowGap;
  }

  const totalW = Number((maxX + pad).toFixed(2));
  const totalH = Number((maxY + pad).toFixed(2));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW.toFixed(2)}mm" height="${totalH.toFixed(2)}mm" viewBox="0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}">
${groups.join('\n')}
</svg>
`;
}
