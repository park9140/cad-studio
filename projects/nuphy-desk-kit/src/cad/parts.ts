import {
  box,
  cone,
  cutAllBisect,
  cylinder,
  fuseAllBisect,
  getBounds,
  intersect,
  isValid,
  loft,
  measureVolume,
  rotate,
  Sketcher,
  translate,
  unwrap,
  type ValidSolid,
} from 'brepjs';
import type { PartBBox } from '@cad-studio/cad-core';
import {
  computeDerivedSpecs,
  type FlatDeckPartId,
  getFlatDeckLiftMm,
  hasVeneerPockets,
  type NuphyDeskKitConfig,
  TRAY_LAYOUT_CONSTANTS,
} from './params';

export type PartId =
  | 'tray_left_cap'
  | 'tray_kb_left_front'
  | 'tray_kb_left_rear'
  | 'tray_kb_right_front'
  | 'tray_kb_right_rear'
  | 'tray_mouse_deck'
  | 'mouse_wall_cradle'
  | 'mouse_cradle_tpu_pad'
  | 'tray_tpu_foot'
  | 'test_kb_fit_frame'
  | 'test_kb_mid_profile'
  | 'test_mouse_butt_gauge'
  | 'test_locating_male'
  | 'test_locating_female'
  | 'test_m2_screw_fixture';

export interface BuiltPart {
  id: PartId;
  solid: ValidSolid;
  volumeMm3: number;
  bbox: PartBBox;
}

export function getActivePartIds(config: NuphyDeskKitConfig): PartId[] {
  const ids: PartId[] = [
    'tray_left_cap',
    'tray_kb_left_front',
    'tray_kb_left_rear',
    'tray_kb_right_front',
    'tray_kb_right_rear',
    'tray_mouse_deck',
    'mouse_wall_cradle',
  ];
  if (config.includeCradleTpuPad) {
    ids.push('mouse_cradle_tpu_pad');
  }
  if (config.includeTrayTpuFeet) {
    ids.push('tray_tpu_foot');
  }
  ids.push(
    'test_kb_fit_frame',
    'test_kb_mid_profile',
    'test_mouse_butt_gauge',
    'test_locating_male',
    'test_locating_female',
    'test_m2_screw_fixture'
  );
  return ids;
}

function asValidSolid(shape: unknown): ValidSolid {
  return shape as ValidSolid;
}

/** Corner-anchored wrapper around brepjs center-anchored `box()`. */
function boxCorner(
  dx: number,
  dy: number,
  dz: number,
  opts: { at: [number, number, number] }
): ValidSolid {
  const [xMin, yMin, zMin] = opts.at;
  return asValidSolid(
    box(dx, dy, dz, {
      at: [xMin + dx * 0.5, yMin + dy * 0.5, zMin + dz * 0.5],
    })
  );
}

function fuseBatch(shapes: ValidSolid[]): ValidSolid {
  if (shapes.length === 1) return shapes[0];
  return unwrap(fuseAllBisect(shapes)).shape;
}

function cutBatch(base: ValidSolid, tools: ValidSolid[]): ValidSolid {
  if (tools.length === 0) return base;
  return unwrap(cutAllBisect(base, tools)).shape;
}

function intersectSolids(a: ValidSolid, b: ValidSolid): ValidSolid {
  return unwrap(intersect(a, b));
}

function measurePart(id: PartId, solid: ValidSolid): BuiltPart {
  if (!isValid(solid)) {
    throw new Error(`Invalid B-Rep solid generated for ${id}`);
  }
  const volumeMm3 = unwrap(measureVolume(solid));
  const bbox = getBounds(solid);
  return { id, solid, volumeMm3, bbox };
}

/**
 * Self-supporting teardrop horizontal bore along +X w/ roof peak along -Y_cad (points straight +Z_print UP when printed back-face down).
 */
function horizontalTeardropXNegY(
  xMin: number,
  xMax: number,
  yCenter: number,
  zCenter: number,
  radius: number
): ValidSolid {
  const c = radius * Math.SQRT1_2;
  const s = new Sketcher('YZ', xMin)
    .movePointerTo([yCenter - c, zCenter + c])
    .lineTo([yCenter - radius * Math.SQRT2, zCenter])
    .lineTo([yCenter - c, zCenter - c])
    .threePointsArcTo([yCenter - c, zCenter + c], [yCenter + radius, zCenter])
    .close()
    .extrude(xMax - xMin);
  return asValidSolid(s);
}

/**
 * Self-supporting teardrop horizontal bore along +X (single watertight sketch, 45-deg roof, 0 non-manifold seams).
 */
function horizontalTeardropX(
  xMin: number,
  xMax: number,
  yCenter: number,
  zCenter: number,
  radius: number
): ValidSolid {
  const c = radius * Math.SQRT1_2;
  const s = new Sketcher('YZ', xMin)
    .movePointerTo([yCenter + c, zCenter + c])
    .lineTo([yCenter, zCenter + radius * Math.SQRT2])
    .lineTo([yCenter - c, zCenter + c])
    .threePointsArcTo([yCenter + c, zCenter + c], [yCenter, zCenter - radius])
    .close()
    .extrude(xMax - xMin);
  return asValidSolid(s);
}

/**
 * Glue-free elastic press-fit TPU foot socket in base (Z=0): 45-deg entry + biconical diamond detent + pointed conical apex.
 */
function tpuFootSocketCut(cx: number, cy: number, socketDiaMm: number): ValidSolid {
  const r = socketDiaMm * 0.5;
  const apexH = Math.max(2.0, r - 0.15);
  return fuseBatch([
    asValidSolid(cone(r + 0.5, r, 0.7, { at: [cx, cy, -0.1] })),
    asValidSolid(cylinder(r, 1.6, { at: [cx, cy, 0.5] })),
    asValidSolid(cone(r, r + 0.35, 0.4, { at: [cx, cy, 2.0] })),
    asValidSolid(cone(r + 0.35, r, 0.4, { at: [cx, cy, 2.4] })),
    asValidSolid(cylinder(r, 1.15, { at: [cx, cy, 2.75] })),
    asValidSolid(cone(r, 0.15, apexH, { at: [cx, cy, 3.8] })),
  ]);
}

/**
 * Chamfered 8-vertex YZ profile wire used for self-supporting 45° pyramidal locating features.
 */
function makeLocatorWireYZ(x: number, yC: number, zC: number, hy: number, hz: number, ch: number) {
  const c = Math.max(0.15, Math.min(ch, hy * 0.4, hz * 0.4));
  return new Sketcher('YZ', x)
    .movePointerTo([yC - hy + c, zC - hz])
    .lineTo([yC + hy - c, zC - hz])
    .lineTo([yC + hy, zC - hz + c])
    .lineTo([yC + hy, zC + hz - c])
    .lineTo([yC + hy - c, zC + hz])
    .lineTo([yC - hy + c, zC + hz])
    .lineTo([yC - hy, zC + hz - c])
    .lineTo([yC - hy, zC - hz + c])
    .close().wire;
}

/**
 * Self-supporting 45° tapered pyramidal locating boss protruding along X (0.0 g supports in both Z-up & back-face-down prints).
 */
function locatingBossX(
  xFace: number,
  dir: 1 | -1,
  yC: number,
  zC: number,
  hy: number,
  hz: number,
  length: number
): ValidSolid {
  const xRoot = xFace - dir * 0.8;
  const xTip = xFace + dir * length;
  const hyTip = Math.max(0.5, hy - length);
  const hzTip = Math.max(0.5, hz - length);
  const chBase = 0.6;
  const chTip = Math.max(0.2, chBase * 0.5);
  const stations: Array<[number, number, number, number]> = [
    [xRoot, hy, hz, chBase],
    [xFace, hy, hz, chBase],
    [xTip, hyTip, hzTip, chTip],
  ].sort((a, b) => a[0] - b[0]) as Array<[number, number, number, number]>;
  return asValidSolid(
    unwrap(loft(stations.map(([x, wY, wZ, c]) => makeLocatorWireYZ(x, yC, zC, wY, wZ, c)), { ruled: true }))
  );
}

/**
 * Matching 45° tapered pyramidal locating socket recessed into a vertical seam face w/ 0.45 mm axial tip clearance.
 */
function locatingSocketX(
  xFace: number,
  inDir: 1 | -1,
  yC: number,
  zC: number,
  hy: number,
  hz: number,
  length: number,
  clearance: number
): ValidSolid {
  const xOut = xFace - inDir * 0.8;
  const depth = length + 0.45;
  const xDeep = xFace + inDir * depth;
  const hyOpen = hy + clearance;
  const hzOpen = hz + clearance;
  const hyDeep = Math.max(0.45, hyOpen - depth);
  const hzDeep = Math.max(0.45, hzOpen - depth);
  const chOpen = 0.6 + clearance * 0.35;
  const chDeep = Math.max(0.2, chOpen * 0.45);
  const stations: Array<[number, number, number, number]> = [
    [xOut, hyOpen, hzOpen, chOpen],
    [xFace, hyOpen, hzOpen, chOpen],
    [xDeep, hyDeep, hzDeep, chDeep],
  ].sort((a, b) => a[0] - b[0]) as Array<[number, number, number, number]>;
  return asValidSolid(
    unwrap(loft(stations.map(([x, wY, wZ, c]) => makeLocatorWireYZ(x, yC, zC, wY, wZ, c)), { ruled: true }))
  );
}

interface SeamLocatorSpec {
  y: number;
  z: number;
  hy: number;
  hz: number;
  length: number;
}

function getTraySeamLocators(sp: ReturnType<typeof computeTraySpars>): {
  front: SeamLocatorSpec[];
  rearLeftCapAndCenter: SeamLocatorSpec[];
  rearSeam3Mouse: SeamLocatorSpec;
} {
  const midLocY = sp.kbStart - 4.7;
  return {
    front: [
      { y: 10.5, z: 7.2, hy: 3.6, hz: 3.6, length: 2.4 },
      { y: midLocY, z: 7.8, hy: 3.4, hz: 3.8, length: 2.4 },
    ],
    rearLeftCapAndCenter: [
      { y: sp.rearLocatorY, z: 5.4, hy: 3.2, hz: 2.8, length: 2.0 },
      { y: sp.rearLocatorY, z: sp.rearBrowLocatorZ, hy: 3.0, hz: 2.1, length: 1.4 },
    ],
    rearSeam3Mouse: { y: 197.4, z: sp.rearUpperLocatorZ, hy: 3.0, hz: 2.3, length: 1.6 },
  };
}

/**
 * Self-supporting teardrop horizontal bore along +Y (single watertight sketch, 45-deg roof, 0 non-manifold seams).
 */
function horizontalTeardropY(
  xCenter: number,
  yMin: number,
  yMax: number,
  zCenter: number,
  radius: number
): ValidSolid {
  const c = radius * Math.SQRT1_2;
  const s = new Sketcher('XZ', -yMax)
    .movePointerTo([xCenter + c, zCenter + c])
    .lineTo([xCenter, zCenter + radius * Math.SQRT2])
    .lineTo([xCenter - c, zCenter + c])
    .threePointsArcTo([xCenter + c, zCenter + c], [xCenter, zCenter - radius])
    .close()
    .extrude(yMax - yMin);
  return asValidSolid(s);
}

/**
 * Self-supporting horizontal M3 ISO 10642 flat-head countersunk screw bore + 90-deg seat + single-sketch teardrop profiles.
 */
function horizontalM3CountersunkX(
  xSeat: number,
  yCenter: number,
  zCenter: number,
  clearRadius: number,
  shaftLen: number,
  dir: 1 | -1,
  wrenchPocketDepth = 8.0,
  roofAxis: 'z' | 'negY' = 'z'
): ValidSolid {
  const headR = 3.15;
  const coneH = 1.7;
  const accessR = 3.45;
  const upX = -dir;

  const teardropZ = (r: number, z0: number, zLen: number) => {
    const c = r * Math.SQRT1_2;
    if (roofAxis === 'negY') {
      return asValidSolid(
        new Sketcher('XY', z0)
          .movePointerTo([c, -c])
          .lineTo([0, -r * Math.SQRT2])
          .lineTo([-c, -c])
          .threePointsArcTo([c, -c], [0, r])
          .close()
          .extrude(zLen)
      );
    }
    return asValidSolid(
      new Sketcher('XY', z0)
        .movePointerTo([upX * c, c])
        .lineTo([upX * r * Math.SQRT2, 0])
        .lineTo([upX * c, -c])
        .threePointsArcTo([upX * c, c], [-upX * r, 0])
        .close()
        .extrude(zLen)
    );
  };

  const access = teardropZ(accessR, -wrenchPocketDepth - 1.0, wrenchPocketDepth + 1.15);
  const headCone = asValidSolid(cone(headR, clearRadius, coneH, { at: [0, 0, 0] }));
  const shaft = teardropZ(clearRadius, coneH - 0.15, shaftLen + 1.15);

  const full = fuseBatch([access, headCone, shaft]);

  const angleY = dir === 1 ? 90 : -90;
  const oriented = rotate(full, angleY, { axis: [0, 1, 0] });
  return asValidSolid(translate(oriented, [xSeat, yCenter, zCenter]));
}

/**
 * Underside open M3 hex wrench & bolt entry pocket w/ pointed 45-deg gothic roof (0.00 mm² overhang).
 */
function pitchedM3WrenchPocketX(
  xMin: number,
  width: number,
  yCenter: number,
  zTop = 11.6,
  wHalf = 5.6
): ValidSolid {
  const arch = new Sketcher('YZ', xMin)
    .movePointerTo([yCenter - wHalf, -1.0])
    .lineTo([yCenter + wHalf, -1.0])
    .lineTo([yCenter + wHalf, zTop - wHalf])
    .lineTo([yCenter, zTop])
    .lineTo([yCenter - wHalf, zTop - wHalf])
    .close()
    .extrude(width);
  return asValidSolid(arch);
}

/**
 * Bottom-loaded (Z=0, 0 print pauses) vertical captive M3 hex nut track w/ <=43° gothic roof.
 */
function captiveM3NutBottomSlotX(
  xMin: number,
  xThick: number,
  yCenter: number,
  zCenter: number,
  nutFlats: number
): ValidSolid {
  const hf = nutFlats * 0.5;
  const arch = new Sketcher('YZ', xMin)
    .movePointerTo([yCenter - hf, -1.0])
    .lineTo([yCenter + hf, -1.0])
    .lineTo([yCenter + hf, zCenter + hf * 0.58])
    .lineTo([yCenter, zCenter + hf * 1.66])
    .lineTo([yCenter - hf, zCenter + hf * 0.58])
    .close()
    .extrude(xThick);
  return asValidSolid(arch);
}

/**
 * Straight-up hex nut pocket opening into keyboard bay (vertical walls when rear rail prints back-face down, 0 overhang).
 */
function captiveM3NutBaySlotX(
  xMin: number,
  xThick: number,
  yBayOpen: number,
  yCenter: number,
  zCenter: number,
  nutFlats: number
): ValidSolid {
  const hf = nutFlats * 0.5;
  const yEnd = yCenter + hf;
  const s = new Sketcher('XZ', -yEnd)
    .movePointerTo([xMin, zCenter - hf - 0.1])
    .lineTo([xMin + xThick, zCenter - hf - 0.1])
    .lineTo([xMin + xThick, zCenter + hf + 0.1])
    .lineTo([xMin, zCenter + hf + 0.1])
    .close()
    .extrude(yEnd - yBayOpen);
  return asValidSolid(s);
}

/**
 * Wide 22 mm vertical chute bolt & hex-wrench pocket opening into keyboard bay (zero overhang when printed back-face down).
 */
function rearBayM3WrenchPocketX(
  xMin: number,
  width: number,
  yBayOpen: number,
  yCenter: number,
  zCenter: number
): ValidSolid {
  const yEnd = yCenter + 3.4;
  const zMin = zCenter - 3.6;
  const zMax = zCenter + 3.6;
  const arch = new Sketcher('YZ', xMin)
    .movePointerTo([yBayOpen, zMin])
    .lineTo([yEnd, zMin])
    .lineTo([yEnd, zMax])
    .lineTo([yBayOpen, zMax])
    .close()
    .extrude(width);
  return asValidSolid(arch);
}

function roundedSlab(
  x0: number,
  y0: number,
  w: number,
  h: number,
  r: number,
  zMin: number,
  zMax: number
): ValidSolid {
  const rad = Math.min(r, w * 0.45, h * 0.45);
  const s = new Sketcher('XY', zMin)
    .movePointerTo([x0 + rad, y0])
    .lineTo([x0 + w - rad, y0])
    .tangentArcTo([x0 + w, y0 + rad])
    .lineTo([x0 + w, y0 + h - rad])
    .tangentArcTo([x0 + w - rad, y0 + h])
    .lineTo([x0 + rad, y0 + h])
    .tangentArcTo([x0, y0 + h - rad])
    .lineTo([x0, y0 + rad])
    .tangentArcTo([x0 + rad, y0])
    .close()
    .extrude(zMax - zMin);
  return asValidSolid(s);
}

/**
 * Ergonomic YZ cross-section for tray modules:
 * - Crisp 1/8" (3.175 mm) vertical top border rim along front edge (and back edge on mouse pad)
 * - 60-deg underside floating taper (30-deg overhang, 0.0 g supports) along front & mouse rear
 * - Single linear co-planar deck slope across keyboard, wrist rest & 4:3 mouse surface
 */
function buildTrayErgonomicProfile(
  xStart: number,
  width: number,
  totalD: number,
  frontH: number,
  kbStart: number,
  kbFrontH: number,
  rearH: number,
  isMouseDeck: boolean
): ValidSolid {
  const borderH = 3.175;
  const bullnoseR = 1.2;
  const tan30 = Math.tan(Math.PI / 6);
  const rearBevel = 2.2;
  const yFrontCrown = bullnoseR + 0.5;
  const yRearCrown = totalD - bullnoseR - 0.5;

  const frontTaperTopZ = Math.max(2.0, frontH - borderH);
  const frontInsetZ0 = frontTaperTopZ * tan30;

  const sk = new Sketcher('YZ', xStart).movePointerTo([frontInsetZ0, 0]);

  if (isMouseDeck) {
    const rearTaperTopZ = Math.max(2.0, rearH - borderH);
    const rearInsetZ0 = rearTaperTopZ * tan30;
    sk.lineTo([totalD - rearInsetZ0, 0])
      .lineTo([totalD, rearTaperTopZ])
      .lineTo([totalD, rearH - bullnoseR]);
  } else {
    sk.lineTo([totalD - rearBevel, 0])
      .lineTo([totalD, rearBevel])
      .lineTo([totalD, rearH - bullnoseR]);
  }

  const closed = sk
    .tangentArcTo([totalD - bullnoseR, rearH])
    .lineTo([yRearCrown, rearH])
    .lineTo([yFrontCrown, frontH])
    .lineTo([bullnoseR, frontH])
    .tangentArcTo([0, frontH - bullnoseR])
    .lineTo([0, frontTaperTopZ])
    .lineTo([frontInsetZ0, 0])
    .close();

  void kbStart;
  void kbFrontH;
  return asValidSolid(closed.extrude(width));
}

/**
 * Tilted 60-deg underside floating taper + 1/8" (3.175 mm) vertical top rim around outer R14 corners.
 * Left end caps maxSideInset=4.2 mm cleanly so taper never interacts with the keyboard volume or locating bosses.
 */
function buildRoundedOuterMask(
  outerSide: 'left' | 'right',
  width: number,
  totalD: number,
  frontH: number,
  rearH: number,
  cornerR: number,
  maxSideInset?: number
): ValidSolid {
  const borderH = 3.175;
  const tan30 = Math.tan(Math.PI / 6);
  const slopeRad = Math.atan2(rearH - frontH, Math.max(20, totalD - 7.0));
  const slopeDeg = (slopeRad * 180) / Math.PI;
  const cosS = Math.cos(slopeRad);
  const sinS = Math.sin(slopeRad);

  const makeWire = (zL: number, insetSide: number, insetFront: number, insetRear: number) => {
    const r = Math.max(4.0, cornerR - Math.max(insetSide, insetFront, insetRear));
    const yF = (insetFront - 3.5 + zL * sinS) / cosS;
    const yR = (totalD - insetRear - 3.5 + zL * sinS) / cosS;
    if (outerSide === 'left') {
      const xExt = width + 10.0;
      return new Sketcher('XY', zL)
        .movePointerTo([insetSide + r, yF])
        .lineTo([xExt, yF])
        .lineTo([xExt, yR])
        .lineTo([insetSide + r, yR])
        .tangentArcTo([insetSide, yR - r])
        .lineTo([insetSide, yF + r])
        .tangentArcTo([insetSide + r, yF])
        .close().wire;
    }
    const xExt = -10.0;
    const xRight = width - insetSide;
    return new Sketcher('XY', zL)
      .movePointerTo([xExt, yF])
      .lineTo([xRight - r, yF])
      .tangentArcTo([xRight, yF + r])
      .lineTo([xRight, yR - r])
      .tangentArcTo([xRight - r, yR])
      .lineTo([xExt, yR])
      .close().wire;
  };

  const zDeep = -25.0;
  const deepInset = (25.0 - borderH) * tan30;
  const wires =
    outerSide === 'left'
      ? (() => {
          const capInset = maxSideInset ?? 4.2;
          const zKnuckle = -borderH - capInset / tan30;
          return [
            makeWire(zDeep, capInset, deepInset, 0),
            makeWire(zKnuckle, capInset, capInset, 0),
            makeWire(-borderH, 0, 0, 0),
            makeWire(16.0, 0, 0, 0),
          ];
        })()
      : [
          makeWire(zDeep, deepInset, deepInset, deepInset),
          makeWire(-borderH, 0, 0, 0),
          makeWire(16.0, 0, 0, 0),
        ];

  const rawMask = unwrap(loft(wires, { ruled: true }));
  const tilted = rotate(rawMask, slopeDeg, { axis: [1, 0, 0] });
  return asValidSolid(translate(tilted, [0, 3.5, frontH]));
}

/** Softens the outer vertical top edge along X=0 (left cap) or X=W (mouse deck) cleanly while preserving the 1/8" border. */
function outerTopComfortChamferCut(
  side: 'left' | 'right',
  W: number,
  totalD: number,
  frontH: number,
  rearH: number
): ValidSolid {
  const slopeDeg = (Math.atan2(rearH - frontH, totalD - 7.0) * 180) / Math.PI;
  const xTip = side === 'left' ? 0 : W;
  const xDir = side === 'left' ? 1 : -1;
  const bevel = 1.0;
  // Build local chamfer prism along Y centered around Z=0, then rotate by slopeDeg around X
  const prism = new Sketcher('XZ', -(totalD + 12))
    .movePointerTo([xTip - xDir * 6.0, -bevel])
    .lineTo([xTip + xDir * bevel, 4.0])
    .lineTo([xTip - xDir * 6.0, 4.0])
    .close()
    .extrude(totalD + 24);
  const tilted = rotate(prism, slopeDeg, { axis: [1, 0, 0] });
  return asValidSolid(translate(tilted, [0, 3.5, frontH]));
}

/**
 * Raised rear C-channel brow projecting `overhangMm` over the keyboard rear deck (`Z=19.6 -> 26.6 mm`, +1/16" over keycaps),
 * forming an upward-printing C-shape when the rear rails lie back-face down on the PEI bed (`0.0 g` supports).
 */
function buildRearBrowProtrusion(
  xStart: number,
  width: number,
  kbEnd: number,
  totalD: number,
  rearH: number,
  browTopZ: number,
  taperRightToFlush: boolean,
  overhangMm = 5.0,
  rampFrontForFlatPrint = false,
  overhangBottomRearZ = rearH,
  overhangBottomFrontZ = rearH
): ValidSolid {
  const chamfer = 1.4;
  const leadIn = 0.6;
  const zBase = Math.max(8.0, Math.min(rearH, overhangBottomRearZ) - 3.0);
  const yLipFront = kbEnd - overhangMm;
  const sk = new Sketcher('YZ', xStart).movePointerTo([kbEnd, zBase]).lineTo([totalD, zBase]).lineTo([
    totalD,
    browTopZ - chamfer,
  ]).lineTo([totalD - chamfer, browTopZ]);

  if (rampFrontForFlatPrint) {
    // 59-deg upward front ramp on tray_left_cap (printed flat on Z=0) blends smoothly into the C-lip w/ 0 supports
    sk.lineTo([kbEnd, browTopZ]).lineTo([yLipFront, overhangBottomFrontZ]).lineTo([kbEnd, overhangBottomRearZ]);
  } else {
    sk.lineTo([yLipFront + chamfer, browTopZ])
      .lineTo([yLipFront, browTopZ - chamfer])
      .lineTo([yLipFront, overhangBottomFrontZ + leadIn])
      .lineTo([yLipFront + leadIn, overhangBottomFrontZ])
      .lineTo([kbEnd, overhangBottomRearZ]);
  }

  const raw = asValidSolid(sk.close().extrude(width));
  if (!taperRightToFlush) return raw;

  const browRise = Math.max(0.5, browTopZ - rearH);
  const xEnd = xStart + width;
  const xTaperStart = xEnd - browRise;
  const clip = new Sketcher('XZ', -(totalD + 4.0))
    .movePointerTo([xStart - 2.0, zBase - 2.0])
    .lineTo([xEnd + 2.0, zBase - 2.0])
    .lineTo([xEnd + 2.0, rearH])
    .lineTo([xEnd, rearH])
    .lineTo([xTaperStart, browTopZ + 1.0])
    .lineTo([xStart - 2.0, browTopZ + 1.0])
    .close()
    .extrude(totalD - yLipFront + 8.0);
  return intersectSolids(raw, asValidSolid(clip));
}

/**
 * Rounded rectangular rear port/switch window cut vertically through the back-face-down rail (0 overhangs).
 */
function enclosedRearWindowCut(
  xMin: number,
  width: number,
  yStart: number,
  yLen: number,
  zMin: number,
  zMax: number
): ValidSolid {
  const rad = Math.min(2.2, (zMax - zMin) * 0.35, width * 0.2);
  const xMax = xMin + width;
  const s = new Sketcher('XZ', -(yStart + yLen))
    .movePointerTo([xMin + rad, zMin])
    .lineTo([xMax - rad, zMin])
    .tangentArcTo([xMax, zMin + rad])
    .lineTo([xMax, zMax - rad])
    .tangentArcTo([xMax - rad, zMax])
    .lineTo([xMin + rad, zMax])
    .tangentArcTo([xMin, zMax - rad])
    .lineTo([xMin, zMin + rad])
    .tangentArcTo([xMin + rad, zMin])
    .close()
    .extrude(yLen);
  return asValidSolid(s);
}

function computeTraySpars(config: NuphyDeskKitConfig) {
  const specs = computeDerivedSpecs(config);
  const L = TRAY_LAYOUT_CONSTANTS;
  const totalD = specs.totalTrayDepthMm;
  const frontR = L.frontRimMm;
  const wristStart = frontR;
  const wristEnd = frontR + config.wristRestDepthMm;
  const midSparY = wristEnd + L.midDividerMm * 0.5;
  const kbStart = wristEnd + L.midDividerMm;
  const kbEnd = kbStart + specs.kbSlotDepthMm;
  const rearLocatorY = kbEnd + L.rearWallMm * 0.5;
  const frontSparY = 7.8;

  const sparYPositions = [frontSparY, midSparY, rearLocatorY];
  const browTopZ = config.trayHeightMm + L.rearBrowAddHeightMm;
  const rearUpperLocatorZ = Math.min(config.trayHeightMm - 3.5, L.rearUpperLocatorZMm);
  const rearBrowLocatorZ = Number(((L.rearCutoutZMaxMm + browTopZ) * 0.5).toFixed(2));

  const wristSlopeDeg = (specs.wristSlopeRad * 180) / Math.PI;
  const mouseSlopeDeg = (specs.mouseSlopeRad * 180) / Math.PI;

  return {
    specs,
    L,
    totalD,
    wristStart,
    wristEnd,
    kbStart,
    kbEnd,
    rearLocatorY,
    sparYPositions,
    browTopZ,
    rearUpperLocatorZ,
    rearBrowLocatorZ,
    wristSlopeDeg,
    mouseSlopeDeg,
  };
}

/** Eval top surface plane Z(y) across any tray module. */
function evalTopPlaneZ(y: number, frontH: number, rearH: number, totalD: number): number {
  return frontH + ((y - 3.5) / Math.max(20, totalD - 7.0)) * (rearH - frontH);
}

/**
 * Self-supporting <= 44° 2-stage domed gothic arch channel along the long (X) axis (0.00 mm² overhang).
 */
function domedLongAxisVaultX(
  xMin: number,
  xMax: number,
  y0: number,
  y1: number,
  zApex: number
): ValidSolid {
  const hsRaw = (y1 - y0) * 0.5;
  const yMid = (y0 + y1) * 0.5;
  const hs = Math.min(hsRaw, Math.max(2.0, (zApex - 0.6) / 1.04));
  const cy0 = yMid - hs;
  const cy1 = yMid + hs;
  const riseMax = Math.max(2.0, zApex - 0.6);
  const minRiseSlope = hs * 1.04;
  const rise = Math.min(riseMax, Math.max(minRiseSlope, hs * 1.18));
  const dx1 = 0.35 * hs;
  const dx2 = 0.65 * hs;
  const dz2 = Math.min(rise * 0.62, dx2 * 1.035);
  const dz1 = Math.max(dx1 * 1.04, rise - dz2);
  const zSpring = Math.max(0.6, zApex - dz1 - dz2);
  const zKnuckle = zSpring + dz1;

  const sk = new Sketcher('YZ', xMin)
    .movePointerTo([cy0, -1.0])
    .lineTo([cy1, -1.0])
    .lineTo([cy1, zSpring])
    .lineTo([cy1 - dx1, zKnuckle])
    .lineTo([yMid, zApex])
    .lineTo([cy0 + dx1, zKnuckle])
    .lineTo([cy0, zSpring])
    .close()
    .extrude(xMax - xMin);
  return asValidSolid(sk);
}

/**
 * Splits a long-axis domed channel around cross-axis torsional diaphragm ribs (`crossRibT` mm thick).
 */
function pushDomedChannelBays(
  cuts: ValidSolid[],
  xStart: number,
  xEnd: number,
  crossRibXs: number[],
  crossRibT: number,
  y0: number,
  y1: number,
  zApex: number
): void {
  const halfT = crossRibT * 0.5;
  let cursor = xStart;
  const ribs = [...crossRibXs].sort((a, b) => a - b);
  for (const rx of ribs) {
    const bayEnd = Math.min(xEnd, rx - halfT);
    if (bayEnd - cursor >= 12.0) {
      cuts.push(domedLongAxisVaultX(cursor, bayEnd, y0, y1, zApex));
    }
    cursor = Math.max(cursor, rx + halfT);
  }
  if (xEnd - cursor >= 12.0) {
    cuts.push(domedLongAxisVaultX(cursor, xEnd, y0, y1, zApex));
  }
}

/** Evaluate tray top surface Z at a given Y inside the keyboard + rear section. */
function evalKbSurfaceZ(y: number, kbStart: number, kbFrontH: number, rearH: number, totalD: number): number {
  const yRearCrown = totalD - 3.5;
  const t = Math.max(0, Math.min(1, (y - kbStart) / (yRearCrown - kbStart)));
  return kbFrontH + t * (rearH - kbFrontH);
}

interface BreakawayXRun {
  y: number;
  x0: number;
  x1: number;
}

interface BreakawayYRun {
  x: number;
  y0: number;
  y1: number;
}

function subtractIntervals(
  start: number,
  end: number,
  keepouts: ReadonlyArray<readonly [number, number]>
): Array<[number, number]> {
  let spans: Array<[number, number]> = [[start, end]];
  for (const [k0, k1] of keepouts) {
    const next: Array<[number, number]> = [];
    for (const [s, e] of spans) {
      if (k1 <= s || k0 >= e) {
        next.push([s, e]);
      } else {
        if (k0 > s) next.push([s, k0]);
        if (k1 < e) next.push([k1, e]);
      }
    }
    spans = next;
  }
  return spans.filter(([s, e]) => e - s >= 3.0);
}

type RectKeepout = readonly [x0: number, x1: number, y0: number, y1: number];

function subtractRectKeepoutsForYRun(
  x: number,
  y0: number,
  y1: number,
  rects: ReadonlyArray<RectKeepout>
): Array<[number, number]> {
  const yKeepouts: Array<[number, number]> = [];
  for (const [rx0, rx1, ry0, ry1] of rects) {
    if (x + 0.6 > rx0 && x - 0.6 < rx1) {
      yKeepouts.push([ry0, ry1]);
    }
  }
  return subtractIntervals(y0, y1, yKeepouts);
}

function subtractRectKeepoutsForXRun(
  y: number,
  x0: number,
  x1: number,
  rects: ReadonlyArray<RectKeepout>
): Array<[number, number]> {
  const xKeepouts: Array<[number, number]> = [];
  for (const [rx0, rx1, ry0, ry1] of rects) {
    if (y + 0.6 > ry0 && y - 0.6 < ry1) {
      xKeepouts.push([rx0, rx1]);
    }
  }
  return subtractIntervals(x0, x1, xKeepouts);
}

function sampleUniformStations(start: number, end: number, pitch: number): number[] {
  const span = end - start;
  if (span <= 0) return [];
  const n = Math.max(2, Math.round(span / pitch) + 1);
  const res: number[] = [];
  for (let i = 0; i < n; i++) {
    res.push(start + (i / (n - 1)) * span);
  }
  return res;
}

function sampleToothStations(a: number, b: number, pitch = 6.0): number[] {
  const len = b - a;
  if (len < 3.0) return [];
  if (len <= 4.5) return [(a + b) * 0.5];
  const s0 = a + 1.2;
  const s1 = b - 1.2;
  const count = Math.max(2, Math.floor((s1 - s0) / pitch) + 1);
  const pts: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    pts.push(s0 + t * (s1 - s0));
  }
  return pts;
}

/**
 * Generates rib-aligned thin breakaway support fins (0.84 mm 2-perimeter web, 2.0 mm flared Z=0 base foot,
 * 0.22 mm 1-layer breakaway gap + 0.55 mm snap-off teeth every 16 mm) for flat-top-deck printing.
 */
function buildIntegratedBreakawaySupports(
  slopeRad: number,
  zLift: number,
  xRibRuns: BreakawayXRun[],
  yRibRuns: BreakawayYRun[]
): ValidSolid[] {
  const solids: ValidSolid[] = [];
  const cosS = Math.cos(slopeRad);
  const sinS = Math.sin(slopeRad);
  const halfWeb = 0.42;
  const halfFoot = 1.0;

  for (const run of xRibRuns) {
    const len = run.x1 - run.x0;
    if (len < 3.0) continue;
    const yP = run.y * cosS;
    const zBot = zLift - run.y * sinS;
    const zCrest = Math.max(0.8, zBot - 0.22);
    const footH = Math.min(0.4, zCrest * 0.3);
    const zChamferTop = Math.min(zCrest - 0.15, footH + (halfFoot - halfWeb));

    const fin = new Sketcher('YZ', run.x0)
      .movePointerTo([yP - halfFoot, 0])
      .lineTo([yP + halfFoot, 0])
      .lineTo([yP + halfFoot, footH])
      .lineTo([yP + halfWeb, zChamferTop])
      .lineTo([yP + halfWeb, zCrest])
      .lineTo([yP - halfWeb, zCrest])
      .lineTo([yP - halfWeb, zChamferTop])
      .lineTo([yP - halfFoot, footH])
      .close()
      .extrude(len);
    solids.push(asValidSolid(fin));

    const zToothBase = zCrest - 0.2;
    const zToothTop = zBot + 0.3;
    for (const tx of sampleToothStations(run.x0, run.x1)) {
      solids.push(
        boxCorner(0.6, 0.45, zToothTop - zToothBase, {
          at: [tx - 0.3, yP - 0.225, zToothBase],
        })
      );
    }
  }

  for (const run of yRibRuns) {
    const len = run.y1 - run.y0;
    if (len < 3.0) continue;
    const yP0 = run.y0 * cosS;
    const yP1 = run.y1 * cosS;
    const zBot0 = zLift - run.y0 * sinS;
    const zBot1 = zLift - run.y1 * sinS;
    const zCrest0 = Math.max(0.8, zBot0 - 0.22);
    const zCrest1 = Math.max(0.8, zBot1 - 0.22);

    const web = new Sketcher('YZ', run.x - halfWeb)
      .movePointerTo([yP0, 0])
      .lineTo([yP1, 0])
      .lineTo([yP1, zCrest1])
      .lineTo([yP0, zCrest0])
      .close()
      .extrude(halfWeb * 2);
    solids.push(asValidSolid(web));

    const foot = new Sketcher('YZ', run.x - halfFoot)
      .movePointerTo([yP0, 0])
      .lineTo([yP1, 0])
      .lineTo([yP1, 0.45])
      .lineTo([yP0, 0.45])
      .close()
      .extrude(halfFoot * 2);
    solids.push(asValidSolid(foot));

    for (const ty of sampleToothStations(run.y0, run.y1)) {
      const yPk = ty * cosS;
      const zBotK = zLift - ty * sinS;
      const zCrestK = Math.max(0.8, zBotK - 0.22);
      const zToothBase = zCrestK - 0.2;
      const zToothTop = zBotK + 0.3;
      solids.push(
        boxCorner(0.45, 0.6, zToothTop - zToothBase, {
          at: [run.x - 0.225, yPk - 0.3, zToothBase],
        })
      );
    }
  }

  return solids;
}

function applyFlatDeckWithSupports(
  solid: ValidSolid,
  config: NuphyDeskKitConfig,
  partId: FlatDeckPartId,
  xRibRuns: BreakawayXRun[],
  yRibRuns: BreakawayYRun[]
): ValidSolid {
  if (config.flatDeckPrintMode !== 'flat-deck-supports') {
    return solid;
  }
  const specs = computeDerivedSpecs(config);
  const slopeDeg = (specs.kbSlopeRad * 180) / Math.PI;
  const zLift = getFlatDeckLiftMm(config, partId);
  const tilted = asValidSolid(
    translate(rotate(solid, -slopeDeg, { axis: [1, 0, 0] }), [0, 0, zLift])
  );
  const supportSolids = buildIntegratedBreakawaySupports(
    specs.kbSlopeRad,
    zLift,
    xRibRuns,
    yRibRuns
  );
  return fuseBatch([tilted, ...supportSolids]);
}

/** Compute tight-to-deck front lip & rear C-channel underside heights right above the NuPhy Air75 V2 aluminum frame. */
function computeKbDeckLipHeights(
  config: NuphyDeskKitConfig,
  sp: ReturnType<typeof computeTraySpars>
) {
  const { specs, L, kbStart, kbEnd, totalD } = sp;
  const zFront = evalKbSurfaceZ(kbStart, kbStart, config.kbFrontTopMm, config.trayHeightMm, totalD);
  const zRear = evalKbSurfaceZ(kbEnd, kbStart, config.kbFrontTopMm, config.trayHeightMm, totalD);
  const frontLipStartZ = zFront - L.deckAboveKbFrameMm + 0.30;
  const overhangBottomRearZ = zRear - L.deckAboveKbFrameMm + L.kbLipSlideClearZMm;
  const overhangBottomFrontZ = overhangBottomRearZ - L.rearBrowOverhangMm * Math.tan(specs.kbSlopeRad);
  return { zFront, zRear, frontLipStartZ, overhangBottomRearZ, overhangBottomFrontZ };
}

/** Build the NuPhy Air75 V2 sloped bay pocket cutter with 45-deg retainer lips, tight C-overhang & R3.4 mm outer chassis corners. */
function buildSlopedKbBayCutter(
  xMin: number,
  xMax: number,
  kbStart: number,
  kbEnd: number,
  totalD: number,
  kbFrontH: number,
  rearH: number,
  floorZ: number,
  closeRightSide: boolean,
  rearCChannel?: {
    overhangMm: number;
    bottomRearZ: number;
    bottomFrontZ: number;
    leadInChamfer?: number;
  },
  frontLipStartZ?: number
): ValidSolid {
  const bayW = xMax - xMin;
  const zFront = evalKbSurfaceZ(kbStart, kbStart, kbFrontH, rearH, totalD);
  const zRear = evalKbSurfaceZ(kbEnd, kbStart, kbFrontH, rearH, totalD);
  const lipH = 1.8;
  const zFrontLip = frontLipStartZ ?? zFront - lipH;
  const frontBevel = Math.max(0.8, zFront - zFrontLip);

  const sk = new Sketcher('YZ', xMin).movePointerTo([kbStart, floorZ]).lineTo([kbEnd, floorZ]);
  if (rearCChannel) {
    const leadIn = rearCChannel.leadInChamfer ?? 0.6;
    const yLipFront = kbEnd - rearCChannel.overhangMm;
    sk.lineTo([kbEnd, rearCChannel.bottomRearZ])
      .lineTo([yLipFront + leadIn, rearCChannel.bottomFrontZ])
      .lineTo([yLipFront, rearCChannel.bottomFrontZ + leadIn])
      .lineTo([yLipFront, zRear + 12.0]);
  } else {
    sk.lineTo([kbEnd, zRear - lipH]).lineTo([kbEnd - lipH, zRear + 12.0]);
  }
  const yzPocket = sk
    .lineTo([kbStart + frontBevel, zFront + 12.0])
    .lineTo([kbStart, zFrontLip])
    .close()
    .extrude(bayW);

  if (!closeRightSide) {
    return asValidSolid(yzPocket);
  }

  // On right end (closeRightSide === true), add 45-deg overhang lip along right X = xMax AND round corners to R3.4 mm
  const rightCornerPlan = roundedSlab(xMin - 8.0, kbStart, bayW + 8.0, kbEnd - kbStart, 3.4, -2.0, rearH + 8.0);
  const rightBezelLipSlope = (Math.atan2(rearH - kbFrontH, totalD - 3.5 - kbStart) * 180) / Math.PI;
  const rightLipMask = new Sketcher('XZ', -(kbEnd + 2.0))
    .movePointerTo([xMin - 8.0, -10.0])
    .lineTo([xMax, -10.0])
    .lineTo([xMax, -lipH])
    .lineTo([xMax - lipH, 5.0])
    .lineTo([xMin - 8.0, 5.0])
    .close()
    .extrude(kbEnd - kbStart + 4.0);
  const tiltedRightMask = asValidSolid(
    translate(rotate(rightLipMask, rightBezelLipSlope, { axis: [1, 0, 0] }), [0, kbStart, kbFrontH])
  );
  // Keep lower portion below lipH wide up to R3.4 plan boundary, upper portion tapered inward
  const fullLowerMask = roundedSlab(
    xMin - 8.0,
    kbStart,
    bayW + 8.0,
    kbEnd - kbStart,
    3.4,
    -2.0,
    zRear - lipH
  );
  const combinedXMask = fuseBatch([fullLowerMask, intersectSolids(rightCornerPlan, tiltedRightMask)]);
  return intersectSolids(asValidSolid(yzPocket), combinedXMask);
}

function buildTrayKeyboardHalf(
  config: NuphyDeskKitConfig,
  side: 'left' | 'right',
  section: 'front' | 'rear'
): BuiltPart {
  const sp = computeTraySpars(config);
  const {
    specs,
    L,
    totalD,
    kbStart,
    kbEnd,
    sparYPositions,
    browTopZ,
    wristSlopeDeg,
  } = sp;
  const frontH = specs.coplanarFrontHeightMm;
  const kbFrontH = config.kbFrontTopMm;
  const rearH = config.trayHeightMm;
  const W = side === 'left' ? specs.kbLeftPartWidthMm : specs.kbRightPartWidthMm;
  const locs = getTraySeamLocators(sp);
  const locClear = config.locatingClearanceMm;
  const m3ClearR = config.m3ClearanceDiaMm * 0.5;
  const nutFlats = config.m3NutFlatsMm;
  const kbBayXMin = -2.0;
  const kbBayXMax = W + 2.0;
  const lipH = computeKbDeckLipHeights(config, sp);

  if (section === 'rear') {
    // Upward C-channel rail printing back-face down (Y_cad = totalD at Z_print = 0, 0.0 g supports)
    const splitY = kbEnd - 18.0;
    const base = fuseBatch([
      buildTrayErgonomicProfile(0, W, totalD, frontH, kbStart, kbFrontH, rearH, false),
      buildRearBrowProtrusion(
        0,
        W,
        kbEnd,
        totalD,
        rearH,
        browTopZ,
        side === 'right',
        L.rearBrowOverhangMm,
        false,
        lipH.overhangBottomRearZ,
        lipH.overhangBottomFrontZ
      ),
    ]);
    const cuts: ValidSolid[] = [];
    cuts.push(
      buildSlopedKbBayCutter(
        kbBayXMin,
        kbBayXMax,
        kbStart,
        kbEnd,
        totalD,
        kbFrontH,
        rearH,
        config.kbBayFrontFloorMm,
        false,
        {
          overhangMm: L.rearBrowOverhangMm,
          bottomRearZ: lipH.overhangBottomRearZ,
          bottomFrontZ: lipH.overhangBottomFrontZ,
          leadInChamfer: 0.6,
        },
        lipH.frontLipStartZ
      )
    );

    if (side === 'left') {
      cuts.push(
        enclosedRearWindowCut(
          L.usbCutoutStartFromKbLeftMm,
          L.usbCutoutWidthMm,
          kbEnd - 2.0,
          L.rearWallMm + 6.0,
          L.rearCutoutZMinMm,
          L.rearCutoutZMaxMm
        )
      );
    } else {
      const swX =
        specs.kbSlotWidthMm * 0.5 - L.switchCutoutInsetFromKbRightMm - L.switchCutoutWidthMm;
      cuts.push(
        enclosedRearWindowCut(
          swX,
          L.switchCutoutWidthMm,
          kbEnd - 2.0,
          L.rearWallMm + 6.0,
          L.rearCutoutZMinMm,
          L.rearCutoutZMaxMm
        )
      );
    }

    // Printed 45° locating sockets on left seam (X = 0); bosses fuse on right seam (X = W) after split clip
    for (const loc of locs.rearLeftCapAndCenter) {
      cuts.push(locatingSocketX(0, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length, locClear));
    }

    const m3RearY = kbEnd + 3.6;
    const rearSeam3Y = kbEnd + 2.0;
    const m3RearZ = L.m3RearZMm;
    cuts.push(horizontalTeardropXNegY(-2.0, 11.5, m3RearY, m3RearZ, m3ClearR));
    cuts.push(captiveM3NutBaySlotX(6.0, 2.75, kbEnd - 1.0, m3RearY, m3RearZ, nutFlats));
    if (side === 'left') {
      cuts.push(rearBayM3WrenchPocketX(W - 28.0, 22.0, kbEnd - 1.0, m3RearY, m3RearZ));
      cuts.push(horizontalM3CountersunkX(W - 6.0, m3RearY, m3RearZ, m3ClearR, 8.0, 1, 2.0, 'negY'));
    } else {
      cuts.push(horizontalTeardropXNegY(W - 11.5, W + 2.0, rearSeam3Y, m3RearZ, m3ClearR));
      cuts.push(captiveM3NutBaySlotX(W - 8.75, 2.75, kbEnd - 1.0, rearSeam3Y, m3RearZ, nutFlats));
    }

    const carved = cutBatch(base, cuts);
    const isolated = intersectSolids(
      carved,
      boxCorner(W + 4.0, totalD - splitY + 4.0, browTopZ + 6.0, {
        at: [-2.0, splitY, -2.0],
      })
    );
    const rightBosses =
      side === 'left'
        ? locs.rearLeftCapAndCenter.map((loc) =>
            locatingBossX(W, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length)
          )
        : [
            locatingBossX(
              W,
              1,
              locs.rearSeam3Mouse.y,
              locs.rearSeam3Mouse.z,
              locs.rearSeam3Mouse.hy,
              locs.rearSeam3Mouse.hz,
              locs.rearSeam3Mouse.length
            ),
          ];
    const withBosses = fuseBatch([isolated, ...rightBosses]);
    // Rotate -90 deg about X and lift by totalD so back face (Y_cad = totalD) lies flat on Z_print = 0 with C-legs up!
    const bedOriented = asValidSolid(
      translate(rotate(withBosses, -90, { axis: [1, 0, 0] }), [0, 0, totalD])
    );
    return measurePart(side === 'left' ? 'tray_kb_left_rear' : 'tray_kb_right_rear', bedOriented);
  }

  // Front section (prints flat on Z = 0: wrist rest + front bay rail flush to keyboard right seam)
  const base = buildTrayErgonomicProfile(0, W, totalD, frontH, kbStart, kbFrontH, rearH, false);
  const cuts: ValidSolid[] = [];
  cuts.push(
    buildSlopedKbBayCutter(
      kbBayXMin,
      kbBayXMax,
      kbStart,
      kbEnd,
      totalD,
      kbFrontH,
      rearH,
      config.kbBayFrontFloorMm,
      false,
      undefined,
      lipH.frontLipStartZ
    )
  );

  const midOpenLen = specs.kbSlotDepthMm - 36.0;
  if (midOpenLen > 20) {
    cuts.push(
      boxCorner(kbBayXMax - kbBayXMin, midOpenLen, rearH + 6.0, {
        at: [kbBayXMin, kbStart + 18.0, -2.0],
      })
    );
  }

  if (hasVeneerPockets(config)) {
    const pocketDepth = specs.veneerPocketDepthMm;
    const yWristOrigin = L.veneerFrontMarginMm;
    const wristSlopeY0 = 3.5;
    const slopeFrac = (yWristOrigin - wristSlopeY0) / (kbStart - wristSlopeY0);
    const zWristStart = frontH + slopeFrac * (kbFrontH - frontH);
    const marginX = 1.0;
    const pocketWidth =
      side === 'left'
        ? W - marginX + 12.0
        : config.veneerLayout === 'continuous-L'
          ? W + 12.0
          : specs.kbSlotWidthMm * 0.5 - marginX + 10.0;
    const localPocket =
      side === 'left'
        ? roundedSlab(
            marginX,
            -0.2,
            pocketWidth,
            specs.wristTrueSurfaceDepthMm + 0.4,
            config.veneerCornerRadiusMm,
            -pocketDepth,
            10.0
          )
        : roundedSlab(
            -10.0,
            -0.2,
            pocketWidth,
            specs.wristTrueSurfaceDepthMm + 0.4,
            config.veneerCornerRadiusMm,
            -pocketDepth,
            10.0
          );
    const trimClipXMin = side === 'left' ? marginX : -2.0;
    const trimClipW =
      side === 'left'
        ? W - marginX + 2.0
        : (config.veneerLayout === 'continuous-L' ? W : specs.kbSlotWidthMm * 0.5 - marginX) + 2.0;
    const trimmedLocal = intersectSolids(
      localPocket,
      boxCorner(trimClipW, specs.wristTrueSurfaceDepthMm + 4.0, 14.0, {
        at: [trimClipXMin, -2.0, -pocketDepth - 1.0],
      })
    );
    cuts.push(
      asValidSolid(
        translate(rotate(trimmedLocal, wristSlopeDeg, { axis: [1, 0, 0] }), [0, yWristOrigin, zWristStart])
      )
    );
  }

  // Printed 45° locating sockets on left seam (X = 0); bosses fuse on right seam (X = W) after front clip
  for (const loc of locs.front) {
    cuts.push(locatingSocketX(0, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length, locClear));
  }

  if (config.undersideRibMode === 'domed-ribs') {
    const yFrontMin = 12.0;
    const yFrontMax = sparYPositions[1] - 5.5;
    const frontSpan = yFrontMax - yFrontMin;
    const xStart = side === 'left' ? 35.0 : 16.0;
    const xEnd = side === 'left' ? W - 31.0 : W - 40.0;
    const crossRibXs = xEnd - xStart > 48.0 ? [(xStart + xEnd) * 0.5] : [];
    const ribT = 3.2;
    const nFront = frontSpan >= 30.0 ? 2 : 1;
    const chanW = (frontSpan - (nFront - 1) * ribT) / nFront;
    for (let i = 0; i < nFront; i++) {
      const cy0 = yFrontMin + i * (chanW + ribT);
      const cy1 = cy0 + chanW;
      const zApex = evalTopPlaneZ((cy0 + cy1) * 0.5, frontH, rearH, totalD) - specs.veneerPocketDepthMm - 2.4;
      pushDomedChannelBays(cuts, xStart, xEnd, crossRibXs, 3.4, cy0, cy1, zApex);
    }
  }

  if (config.includeTrayTpuFeet) {
    if (side === 'left') {
      cuts.push(tpuFootSocketCut(24.0, 28.0, config.tpuFootSocketDiaMm));
    } else {
      cuts.push(tpuFootSocketCut(W - 28.0, 28.0, config.tpuFootSocketDiaMm));
    }
  }

  const wristM3Ys = [22.0, 44.0];
  const m3WristZ = L.m3WristZMm;
  if (side === 'left') {
    for (const my of wristM3Ys) {
      cuts.push(horizontalTeardropX(-2.0, 11.5, my, m3WristZ, m3ClearR));
      cuts.push(captiveM3NutBottomSlotX(5.5, 2.75, my, m3WristZ, nutFlats));
      cuts.push(pitchedM3WrenchPocketX(W - 28.0, 22.0, my, 11.6));
      cuts.push(horizontalM3CountersunkX(W - 6.0, my, m3WristZ, m3ClearR, 8.0, 1, 2.0));
    }
  } else {
    for (const my of wristM3Ys) {
      cuts.push(horizontalTeardropX(-2.0, 11.5, my, m3WristZ, m3ClearR));
      cuts.push(captiveM3NutBottomSlotX(6.0, 2.75, my, m3WristZ, nutFlats));
      cuts.push(horizontalTeardropX(W - 11.5, W + 2.0, my, m3WristZ, m3ClearR));
      cuts.push(captiveM3NutBottomSlotX(W - 8.75, 2.75, my, m3WristZ, nutFlats));
    }
  }

  const carved = cutBatch(base, cuts);
  const frontEndY = kbStart + 20.0;
  const isolatedFront = intersectSolids(
    carved,
    boxCorner(W + 4.0, frontEndY + 2.0, rearH + 6.0, {
      at: [-2.0, -2.0, -2.0],
    })
  );
  const rightBosses = locs.front.map((loc) =>
    locatingBossX(W, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length)
  );
  let finalSolid = fuseBatch([isolatedFront, ...rightBosses]);

  if (config.flatDeckPrintMode === 'flat-deck-supports') {
    const frontInsetZ0 = Math.max(2.0, frontH - 3.175) * Math.tan(Math.PI / 6);
    const yFrontMin = 12.0;
    const yFrontMax = sparYPositions[1] - 5.5;
    const frontSpan = yFrontMax - yFrontMin;
    const ribT = 3.2;
    const crossRibT = 3.4;
    const nFront = frontSpan >= 30.0 ? 2 : 1;
    const chanW = (frontSpan - (nFront - 1) * ribT) / nFront;
    const xStart = side === 'left' ? 35.0 : 16.0;
    const xEnd = side === 'left' ? W - 31.0 : W - 40.0;
    const crossRibXs = xEnd - xStart > 48.0 ? [(xStart + xEnd) * 0.5] : [];

    const rects: RectKeepout[] = [];
    if (config.undersideRibMode === 'domed-ribs') {
      const sortedCross = [...crossRibXs].sort((a, b) => a - b);
      for (let i = 0; i < nFront; i++) {
        const cy0 = yFrontMin + i * (chanW + ribT);
        const cy1 = cy0 + chanW;
        let cursor = xStart;
        for (const rx of sortedCross) {
          const bayEnd = Math.min(xEnd, rx - crossRibT * 0.5);
          if (bayEnd - cursor >= 12.0) {
            rects.push([cursor - 0.4, bayEnd + 0.4, cy0 - 0.4, cy1 + 0.4]);
          }
          cursor = Math.max(cursor, rx + crossRibT * 0.5);
        }
        if (xEnd - cursor >= 12.0) {
          rects.push([cursor - 0.4, xEnd + 0.4, cy0 - 0.4, cy1 + 0.4]);
        }
      }
    }
    for (const my of wristM3Ys) {
      if (side === 'left') {
        rects.push([4.8, 9.0, my - 3.4, my + 3.4], [W - 28.6, W - 5.4, my - 6.0, my + 6.0]);
      } else {
        rects.push([5.2, 9.5, my - 3.4, my + 3.4], [W - 9.4, W - 5.2, my - 3.4, my + 3.4]);
      }
    }
    const xRuns: BreakawayXRun[] = [];
    if (config.includeTrayTpuFeet) {
      const fx = side === 'left' ? 24.0 : W - 28.0;
      const tpuX0 = Math.max(1.0, fx - 3.5);
      const tpuX1 = Math.min(W - 1.0, fx + 3.5);
      for (const ty of [28.0 - 4.3, 28.0 + 4.3]) {
        for (const [s, e] of subtractRectKeepoutsForXRun(ty, tpuX0, tpuX1, rects)) {
          xRuns.push({ y: ty, x0: s, x1: e });
        }
      }
      rects.push([fx - 4.4, fx + 4.4, 28.0 - 4.4, 28.0 + 4.4]);
    }

    const yEdgeFront = frontInsetZ0 + 0.6;
    const yEdgeRear = kbStart + 17.4;
    const xCandidateYs = [yEdgeFront];
    if (config.undersideRibMode === 'domed-ribs') {
      for (let i = 0; i < nFront - 1; i++) {
        xCandidateYs.push(yFrontMin + (i + 1) * chanW + i * ribT + ribT * 0.5);
      }
    } else {
      xCandidateYs.push((yFrontMin + yFrontMax) * 0.5);
    }
    xCandidateYs.push(sparYPositions[1], kbStart + 7.5, yEdgeRear);

    for (const cy of xCandidateYs) {
      for (const [s, e] of subtractRectKeepoutsForXRun(cy, 0.8, W - 0.8, rects)) {
        xRuns.push({ y: cy, x0: s, x1: e });
      }
    }

    const rawYFinXs = [...sampleUniformStations(1.0, W - 1.0, 10.0), ...crossRibXs].sort(
      (a, b) => a - b
    );
    const yFinXs: number[] = [];
    for (const rx of rawYFinXs) {
      if (yFinXs.length === 0 || rx - yFinXs[yFinXs.length - 1] >= 2.2) {
        yFinXs.push(rx);
      }
    }
    const yRuns: BreakawayYRun[] = [];
    for (const rx of yFinXs) {
      for (const [s, e] of subtractRectKeepoutsForYRun(rx, yEdgeFront, yEdgeRear, rects)) {
        yRuns.push({ x: rx, y0: s, y1: e });
      }
    }

    finalSolid = applyFlatDeckWithSupports(
      finalSolid,
      config,
      side === 'left' ? 'tray_kb_left_front' : 'tray_kb_right_front',
      xRuns,
      yRuns
    );
  }

  return measurePart(
    side === 'left' ? 'tray_kb_left_front' : 'tray_kb_right_front',
    finalSolid
  );
}

/** Pulsefire Haste 2 half-width & hump profile curves shared between B-Rep cup lofting & 3D ref. */
function pulsefireHalfWidthAt(sMm: number, maxW: number): number {
  const t = Math.min(0.32, Math.max(0.01, sMm / 124.3));
  const hwMax = maxW * 0.5;
  if (t < 0.25) return hwMax * Math.sqrt(Math.max(0.04, 1 - Math.pow(1 - t / 0.25, 2.2)));
  const u = (t - 0.25) / 0.47;
  return hwMax * (1.0 - 0.085 * Math.sin(Math.PI * u));
}

function pulsefireHeightAt(sMm: number, maxH: number): number {
  const t = Math.min(0.35, Math.max(0.01, sMm / 124.3));
  return maxH * Math.pow(Math.sin(((t / 0.44) * Math.PI) / 2), 0.72);
}

/** Shared symmetrical U-profile XY wire for both the Pulsefire Haste 2 cradle and bottom/butt gauge. */
function makeCradleUWire(z: number, halfW: number, yFront: number, yBack = 0) {
  const depth = Math.max(6, yFront - yBack);
  const arcR = Math.min(halfW * 0.78, depth * 0.72);
  return new Sketcher('XY', z)
    .movePointerTo([-halfW, yBack])
    .lineTo([halfW, yBack])
    .lineTo([hwClamp(halfW), yFront - arcR])
    .tangentArcTo([halfW - arcR, yFront])
    .lineTo([-(halfW - arcR), yFront])
    .tangentArcTo([-halfW, yFront - arcR])
    .lineTo([-halfW, yBack])
    .close().wire;
}

function hwClamp(v: number): number {
  return v;
}

/**
 * Forms a self-supporting (<= 45°) multi-station lofted cup rising up underneath the
 * curved back shell of the HyperX Pulsefire Haste 2 to cradle and hold it securely.
 */
function buildPulsefireCradleCup(
  config: NuphyDeskKitConfig,
  backBaseY: number,
  floorH: number,
  plateH: number,
  wallT = 5.4
): { outerCup: ValidSolid; innerPocket: ValidSolid; frontTopY: number; cupTopZ: number } {
  const lipH = config.cradlePocketDepthMm;
  const cupTopZ = floorH + 24.0 + lipH;
  const ySkate = (z: number) => backBaseY - Math.max(0, z - floorH) * (5.5 / (plateH - floorH));

  const z0 = floorH;
  const hw = (s: number) => pulsefireHalfWidthAt(s, config.mouseWidthMm);
  const ht = (s: number) => pulsefireHeightAt(s, config.mouseHeightMm);

  const outerStations: Array<[number, number, number]> = [
    [0.0, 17.6 + wallT, Math.max(11.5, backBaseY + 6.6 + wallT - z0 * 0.72)],
    [z0 * 0.45, 19.4 + wallT, Math.max(12.8, backBaseY + 7.4 + wallT - z0 * 0.35)],
    [z0, 21.6 + wallT, Math.max(14.0, backBaseY + 8.4 + wallT)],
    [z0 + 6.0, Math.max(23.6 + wallT, hw(6) + wallT), ySkate(z0 + 6.0) + ht(6) + wallT + 1.0],
    [z0 + 12.0, hw(12) + wallT, ySkate(z0 + 12.0) + ht(12) + wallT + 1.0],
    [z0 + 18.0, hw(18) + wallT, ySkate(z0 + 18.0) + ht(18) + wallT + 1.0],
    [z0 + 24.0, hw(24) + wallT, ySkate(z0 + 24.0) + ht(24) + wallT + 1.0],
    [cupTopZ, hw(30) + wallT, ySkate(cupTopZ) + ht(30) + wallT + 0.8],
  ];
  // Clamp consecutive outer stations so every flare step stays <= 42 deg (0.0 g supports)
  for (let i = 1; i < outerStations.length; i++) {
    const dz = outerStations[i][0] - outerStations[i - 1][0];
    outerStations[i][1] = Math.min(outerStations[i][1], outerStations[i - 1][1] + dz * 0.88);
    outerStations[i][2] = Math.min(outerStations[i][2], outerStations[i - 1][2] + dz * 0.88);
  }

  const outerCup = asValidSolid(
    unwrap(loft(outerStations.map(([z, hW, yf]) => makeCradleUWire(z, hW, yf, 0)), { ruled: true }))
  );

  const zTopOpen = cupTopZ + 4.0;
  const innerStations: Array<[number, number, number, number]> = [
    [z0, Math.max(18.0, hw(1.5) + 1.0), ySkate(z0) + Math.max(9.0, ht(1.5) + 1.4), ySkate(z0)],
    [z0 + 6.0, hw(6) + 1.0, ySkate(z0 + 6.0) + ht(6) + 1.4, ySkate(z0 + 6.0)],
    [z0 + 12.0, hw(12) + 1.0, ySkate(z0 + 12.0) + ht(12) + 1.4, ySkate(z0 + 12.0)],
    [z0 + 18.0, hw(18) + 1.0, ySkate(z0 + 18.0) + ht(18) + 1.4, ySkate(z0 + 18.0)],
    [z0 + 24.0, hw(24) + 1.0, ySkate(z0 + 24.0) + ht(24) + 1.4, ySkate(z0 + 24.0)],
    [zTopOpen, hw(33) + 1.2, ySkate(zTopOpen) + ht(33) + 1.8, ySkate(zTopOpen)],
  ];

  const innerPocket = asValidSolid(
    unwrap(loft(innerStations.map(([z, hW, yf, yb]) => makeCradleUWire(z, hW, yf, yb)), { ruled: true }))
  );

  const frontTopY = outerStations[outerStations.length - 1][2];
  return { outerCup, innerPocket, frontTopY, cupTopZ };
}

function buildTrayMouseDeck(config: NuphyDeskKitConfig): BuiltPart {
  const sp = computeTraySpars(config);
  const {
    specs,
    L,
    totalD,
    kbStart,
    kbEnd,
    sparYPositions,
    mouseSlopeDeg,
  } = sp;
  const frontH = specs.coplanarFrontHeightMm;
  const kbFrontH = config.kbFrontTopMm;
  const rearH = config.trayHeightMm;
  const locs = getTraySeamLocators(sp);
  const locClear = config.locatingClearanceMm;
  const m3ClearR = config.m3ClearanceDiaMm * 0.5;
  const W = specs.mouseDeckPartWidthMm;

  const rawProf = buildTrayErgonomicProfile(0, W, totalD, frontH, kbStart, kbFrontH, rearH, true);
  const base = intersectSolids(
    rawProf,
    buildRoundedOuterMask('right', W, totalD, frontH, rearH, config.outerCornerRadiusMm)
  );
  const cuts: ValidSolid[] = [];

  cuts.push(outerTopComfortChamferCut('right', W, totalD, frontH, rearH));

  // 1. Sloped 4:3 monolithic mousing veneer inlay pocket (250.40 mm exact width inside left divider + right rim)
  if (hasVeneerPockets(config)) {
    const yMouseOrigin = L.veneerFrontMarginMm;
    const slopeFrac = (yMouseOrigin - 3.5) / (totalD - 7.0);
    const zMouseStart = frontH + slopeFrac * (rearH - frontH);
    const pocketDepth = specs.veneerPocketDepthMm;

    if (config.veneerLayout === 'continuous-L') {
      const bridgeW = L.rightDividerWidthMm + specs.mouseAreaWidthMm;
      const rawPocket = roundedSlab(
        -16.0,
        -0.2,
        bridgeW + 16.0,
        specs.mouseTrueSurfaceHeightMm + 0.4,
        config.veneerCornerRadiusMm,
        -pocketDepth,
        10.0
      );
      const clippedPocket = intersectSolids(
        rawPocket,
        boxCorner(bridgeW + 2.5, specs.mouseTrueSurfaceHeightMm + 4.0, 14.0, {
          at: [-2.0, -2.0, -pocketDepth - 1.0],
        })
      );
      cuts.push(
        asValidSolid(
          translate(rotate(clippedPocket, mouseSlopeDeg, { axis: [1, 0, 0] }), [0, yMouseOrigin, zMouseStart])
        )
      );
    } else {
      const pocket = roundedSlab(
        L.rightDividerWidthMm,
        -0.2,
        specs.mouseAreaWidthMm,
        specs.mouseTrueSurfaceHeightMm + 0.4,
        config.veneerCornerRadiusMm,
        -pocketDepth,
        10.0
      );
      cuts.push(
        asValidSolid(
          translate(rotate(pocket, mouseSlopeDeg, { axis: [1, 0, 0] }), [0, yMouseOrigin, zMouseStart])
        )
      );
    }
  }

  // 2. Long-axis domed gothic channels separated by 3.2 mm ribs + 2× cross-axis torsional diaphragms (0.00 mm² overhang)
  if (config.undersideRibMode === 'domed-ribs' && W > 80) {
    const ribT = 3.2;
    const crossRibT = 3.4;
    const crossRibXs = [W * 0.35, W * 0.65];
    const deckOffsetBelowPocket = specs.veneerPocketDepthMm + 2.4;

    // Zone A: front mouse deck ahead of mid spar
    const yFrontMin = 12.0;
    const yFrontMax = sparYPositions[1] - 5.5;
    const frontSpan = yFrontMax - yFrontMin;
    if (frontSpan >= 14.0) {
      const nFront = frontSpan >= 30.0 ? 2 : 1;
      const chanW = (frontSpan - (nFront - 1) * ribT) / nFront;
      const xStart = 31.0;
      const xEnd = W - 31.0;
      for (let i = 0; i < nFront; i++) {
        const cy0 = yFrontMin + i * (chanW + ribT);
        const cy1 = cy0 + chanW;
        const zApex = evalTopPlaneZ((cy0 + cy1) * 0.5, frontH, rearH, totalD) - deckOffsetBelowPocket;
        pushDomedChannelBays(cuts, xStart, xEnd, crossRibXs, crossRibT, cy0, cy1, zApex);
      }
    }

    // Zone B: main mouse bay behind mid spar -> dynamic channel count keeps <= 44 deg arches
    const yMainMin = sparYPositions[1] + 5.8;
    const yMainMax = totalD - 15.0;
    const mainSpan = yMainMax - yMainMin;
    if (mainSpan >= 40.0) {
      const zApexFrontB = evalTopPlaneZ(yMainMin + 12.0, frontH, rearH, totalD) - deckOffsetBelowPocket;
      const maxSafeChanW = Math.max(14.0, (zApexFrontB - 1.0) / 0.53);
      const nMain = Math.max(4, Math.ceil((mainSpan + ribT) / (maxSafeChanW + ribT)));
      const chanW = (mainSpan - (nMain - 1) * ribT) / nMain;
      for (let i = 0; i < nMain; i++) {
        const cy0 = yMainMin + i * (chanW + ribT);
        const cy1 = cy0 + chanW;
        const zApex = evalTopPlaneZ((cy0 + cy1) * 0.5, frontH, rearH, totalD) - deckOffsetBelowPocket;
        const xStart = i < nMain - 1 ? 18.0 : 39.5;
        const xEnd = i < nMain - 1 ? W - 15.0 : W - 31.0;
        pushDomedChannelBays(cuts, xStart, xEnd, crossRibXs, crossRibT, cy0, cy1, zApex);
      }
    }
  }

  // 3. 3× Press-fit TPU foot sockets on monolithic mouse deck (clear of 60-deg perimeter tapers)
  if (config.includeTrayTpuFeet) {
    cuts.push(tpuFootSocketCut(28.0, totalD - 28.0, config.tpuFootSocketDiaMm));
    cuts.push(tpuFootSocketCut(W - 20.0, 32.0, config.tpuFootSocketDiaMm));
    cuts.push(tpuFootSocketCut(W - 20.0, totalD - 32.0, config.tpuFootSocketDiaMm));
  }

  // 4. Printed 45° locating sockets across Seam 3 on left face (front, mid-divider & upper rear)
  for (const loc of locs.front) {
    cuts.push(locatingSocketX(0, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length, locClear));
  }
  cuts.push(
    locatingSocketX(
      0,
      1,
      locs.rearSeam3Mouse.y,
      locs.rearSeam3Mouse.z,
      locs.rearSeam3Mouse.hy,
      locs.rearSeam3Mouse.hz,
      locs.rearSeam3Mouse.length,
      locClear
    )
  );

  // 5. Concealed M3×16 flat-head Seam 3 bolts + widened 22 mm underside wrench pockets (0.00 mm² overhang)
  const wristM3Ys = [22.0, 44.0];
  const m3WristZ = L.m3WristZMm;
  const rearSeam3Y = kbEnd + 2.0;
  const m3RearZ = L.m3RearZMm;

  for (const my of wristM3Ys) {
    cuts.push(pitchedM3WrenchPocketX(6.0, 22.0, my, 11.6));
    cuts.push(horizontalM3CountersunkX(6.0, my, m3WristZ, m3ClearR, 8.0, -1, 2.0));
  }
  cuts.push(pitchedM3WrenchPocketX(6.0, 22.0, rearSeam3Y, m3RearZ + 4.8, 4.8));
  cuts.push(horizontalM3CountersunkX(6.0, rearSeam3Y, m3RearZ, m3ClearR, 8.0, -1, 2.0));

  let finalSolid = cutBatch(base, cuts);
  if (config.flatDeckPrintMode === 'flat-deck-supports') {
    const tan30 = Math.tan(Math.PI / 6);
    const frontInsetZ0 = Math.max(2.0, frontH - 3.175) * tan30;
    const rearInsetZ0 = Math.max(2.0, rearH - 3.175) * tan30;
    const ribT = 3.2;
    const crossRibT = 3.4;
    const crossRibXs = W > 80 ? [W * 0.35, W * 0.65] : [];
    const sortedCross = [...crossRibXs].sort((a, b) => a - b);

    const rects: RectKeepout[] = [];
    const addDomedKeepouts = (xStart: number, xEnd: number, cy0: number, cy1: number) => {
      let cursor = xStart;
      for (const rx of sortedCross) {
        const bayEnd = Math.min(xEnd, rx - crossRibT * 0.5);
        if (bayEnd - cursor >= 12.0) {
          rects.push([cursor - 0.4, bayEnd + 0.4, cy0 - 0.4, cy1 + 0.4]);
        }
        cursor = Math.max(cursor, rx + crossRibT * 0.5);
      }
      if (xEnd - cursor >= 12.0) {
        rects.push([cursor - 0.4, xEnd + 0.4, cy0 - 0.4, cy1 + 0.4]);
      }
    };

    const yEdgeFront = frontInsetZ0 + 0.6;
    const yEdgeRear = totalD - rearInsetZ0 - 0.6;
    const xTargets: Array<{ y: number; xMin: number; xMax: number }> = [
      { y: yEdgeFront, xMin: 0.8, xMax: W - 15.5 },
    ];

    const yFrontMin = 12.0;
    const yFrontMax = sparYPositions[1] - 5.5;
    const frontSpan = yFrontMax - yFrontMin;
    if (frontSpan >= 14.0) {
      const nFront = frontSpan >= 30.0 ? 2 : 1;
      const chanW = (frontSpan - (nFront - 1) * ribT) / nFront;
      if (config.undersideRibMode === 'domed-ribs' && W > 80) {
        for (let i = 0; i < nFront; i++) {
          const cy0 = yFrontMin + i * (chanW + ribT);
          addDomedKeepouts(31.0, W - 31.0, cy0, cy0 + chanW);
        }
      }
      if (config.undersideRibMode === 'domed-ribs' && nFront > 1) {
        for (let i = 0; i < nFront - 1; i++) {
          xTargets.push({
            y: yFrontMin + (i + 1) * chanW + i * ribT + ribT * 0.5,
            xMin: 0.8,
            xMax: W - 11.2,
          });
        }
      } else {
        xTargets.push({ y: (yFrontMin + yFrontMax) * 0.5, xMin: 0.8, xMax: W - 11.2 });
      }
    }

    xTargets.push({ y: sparYPositions[1], xMin: 0.8, xMax: W - 11.2 });

    const yMainMin = sparYPositions[1] + 5.8;
    const yMainMax = totalD - 15.0;
    const mainSpan = yMainMax - yMainMin;
    if (mainSpan >= 40.0) {
      const deckOffsetBelowPocket = specs.veneerPocketDepthMm + 2.4;
      const zApexFrontB = evalTopPlaneZ(yMainMin + 12.0, frontH, rearH, totalD) - deckOffsetBelowPocket;
      const maxSafeChanW = Math.max(14.0, (zApexFrontB - 1.0) / 0.53);
      const nMain = Math.max(4, Math.ceil((mainSpan + ribT) / (maxSafeChanW + ribT)));
      const chanW = (mainSpan - (nMain - 1) * ribT) / nMain;
      for (let i = 0; i < nMain; i++) {
        const cy0 = yMainMin + i * (chanW + ribT);
        if (config.undersideRibMode === 'domed-ribs' && W > 80) {
          const xS = i < nMain - 1 ? 18.0 : 39.5;
          const xE = i < nMain - 1 ? W - 15.0 : W - 31.0;
          addDomedKeepouts(xS, xE, cy0, cy0 + chanW);
        }
        if (i < nMain - 1) {
          xTargets.push({
            y: cy0 + chanW + ribT * 0.5,
            xMin: 0.8,
            xMax: W - 11.2,
          });
        }
      }
    }

    xTargets.push({ y: yEdgeRear, xMin: 0.8, xMax: W - 17.5 });

    for (const my of wristM3Ys) {
      rects.push([5.4, 28.6, my - 6.0, my + 6.0]);
    }
    rects.push([5.4, 28.6, rearSeam3Y - 5.4, rearSeam3Y + 5.4]);
    const xRuns: BreakawayXRun[] = [];
    if (config.includeTrayTpuFeet) {
      const tpuCenters: Array<[number, number]> = [
        [28.0, totalD - 28.0],
        [W - 20.0, 32.0],
        [W - 20.0, totalD - 32.0],
      ];
      for (const [fx, fy] of tpuCenters) {
        const tpuX0 = Math.max(1.0, fx - 3.5);
        const tpuX1 = Math.min(W - 11.2, fx + 3.5);
        for (const ty of [fy - 4.3, fy + 4.3]) {
          for (const [s, e] of subtractRectKeepoutsForXRun(ty, tpuX0, tpuX1, rects)) {
            xRuns.push({ y: ty, x0: s, x1: e });
          }
        }
      }
      rects.push(
        [23.6, 32.4, totalD - 32.4, totalD - 23.6],
        [W - 24.4, W - 15.6, 27.6, 36.4],
        [W - 24.4, W - 15.6, totalD - 36.4, totalD - 27.6]
      );
    }

    for (const tgt of xTargets) {
      for (const [s, e] of subtractRectKeepoutsForXRun(tgt.y, tgt.xMin, tgt.xMax, rects)) {
        xRuns.push({ y: tgt.y, x0: s, x1: e });
      }
    }

    const rawYFinXs = [...sampleUniformStations(1.0, W - 16.0, 12.0), ...crossRibXs].sort(
      (a, b) => a - b
    );
    const yFinXs: number[] = [];
    for (const rx of rawYFinXs) {
      if (yFinXs.length === 0 || rx - yFinXs[yFinXs.length - 1] >= 2.2) {
        yFinXs.push(rx);
      }
    }
    const yRuns: BreakawayYRun[] = [];
    for (const rx of yFinXs) {
      for (const [s, e] of subtractRectKeepoutsForYRun(rx, yEdgeFront, yEdgeRear, rects)) {
        yRuns.push({ x: rx, y0: s, y1: e });
      }
    }
    for (const [s, e] of subtractRectKeepoutsForYRun(
      W - 11.2,
      15.5,
      totalD - rearInsetZ0 - 9.5,
      rects
    )) {
      yRuns.push({ x: W - 11.2, y0: s, y1: e });
    }

    finalSolid = applyFlatDeckWithSupports(
      finalSolid,
      config,
      'tray_mouse_deck',
      xRuns,
      yRuns
    );
  }

  return measurePart('tray_mouse_deck', finalSolid);
}

export function buildPartById(config: NuphyDeskKitConfig, partId: PartId): BuiltPart {
  const sp = computeTraySpars(config);
  const {
    specs,
    L,
    totalD,
    kbStart,
    kbEnd,
    browTopZ,
  } = sp;
  const frontH = specs.coplanarFrontHeightMm;
  const kbFrontH = config.kbFrontTopMm;
  const rearH = config.trayHeightMm;
  const locs = getTraySeamLocators(sp);

  if (partId === 'tray_left_cap') {
    const W = L.leftCapWidthMm;
    const lipH = computeKbDeckLipHeights(config, sp);
    const rawProf = fuseBatch([
      buildTrayErgonomicProfile(0, W, totalD, frontH, kbStart, kbFrontH, rearH, false),
      buildRearBrowProtrusion(
        0,
        W,
        kbEnd,
        totalD,
        rearH,
        browTopZ,
        false,
        L.rearBrowOverhangMm,
        true,
        lipH.overhangBottomRearZ,
        lipH.overhangBottomFrontZ
      ),
    ]);
    const outerMask = buildRoundedOuterMask('left', W, totalD, frontH, rearH, config.outerCornerRadiusMm, 4.2);
    const base = intersectSolids(rawProf, outerMask);
    const cuts: ValidSolid[] = [];

    cuts.push(outerTopComfortChamferCut('left', W, totalD, frontH, rearH));

    if (config.includeTrayTpuFeet) {
      cuts.push(tpuFootSocketCut(8.4, 160.0, config.tpuFootSocketDiaMm));
    }

    const m3ClearR = config.m3ClearanceDiaMm * 0.5;
    const m3RearY = kbEnd + 3.6;
    for (const my of [22.0, 44.0]) {
      cuts.push(horizontalM3CountersunkX(5.5, my, L.m3WristZMm, m3ClearR, 9.0, 1, 8.0));
    }
    cuts.push(horizontalM3CountersunkX(6.0, m3RearY, L.m3RearZMm, m3ClearR, 8.5, 1, 8.0));

    const carved = cutBatch(base, cuts);
    const capBosses = [...locs.front, ...locs.rearLeftCapAndCenter].map((loc) =>
      locatingBossX(W, 1, loc.y, loc.z, loc.hy, loc.hz, loc.length)
    );
    let finalSolid = fuseBatch([carved, ...capBosses]);
    if (config.flatDeckPrintMode === 'flat-deck-supports') {
      const frontInsetZ0 = Math.max(2.0, frontH - 3.175) * Math.tan(Math.PI / 6);
      const tpuKeepout: Array<[number, number]> = config.includeTrayTpuFeet
        ? [[154.5, 165.5]]
        : [];
      const yRuns: BreakawayYRun[] = [];
      for (const [s, e] of subtractIntervals(17.0, totalD - 17.0, tpuKeepout)) {
        yRuns.push({ x: 5.4, y0: s, y1: e });
      }
      for (const [s, e] of subtractIntervals(12.0, totalD - 12.0, tpuKeepout)) {
        yRuns.push({ x: 8.4, y0: s, y1: e });
      }
      for (const [s, e] of subtractIntervals(frontInsetZ0 + 0.8, totalD - 2.8, tpuKeepout)) {
        yRuns.push({ x: 11.5, y0: s, y1: e });
      }
      const xRuns: BreakawayXRun[] = [
        { y: 12.0, x0: 8.4, x1: 11.5 },
        { y: totalD - 12.0, x0: 8.4, x1: 11.5 },
      ];
      if (config.includeTrayTpuFeet) {
        xRuns.push({ y: 160.0 - 4.3, x0: 5.4, x1: 11.5 }, { y: 160.0 + 4.3, x0: 5.4, x1: 11.5 });
      }
      for (let ry = 18.0; ry <= totalD - 18.0; ry += 16.0) {
        if (config.includeTrayTpuFeet && ry >= 153.5 && ry <= 166.5) continue;
        xRuns.push({ y: ry, x0: 5.4, x1: 11.5 });
      }
      finalSolid = applyFlatDeckWithSupports(finalSolid, config, 'tray_left_cap', xRuns, yRuns);
    }
    return measurePart('tray_left_cap', finalSolid);
  }

  if (partId === 'tray_kb_left_front') {
    return buildTrayKeyboardHalf(config, 'left', 'front');
  }

  if (partId === 'tray_kb_left_rear') {
    return buildTrayKeyboardHalf(config, 'left', 'rear');
  }

  if (partId === 'tray_kb_right_front') {
    return buildTrayKeyboardHalf(config, 'right', 'front');
  }

  if (partId === 'tray_kb_right_rear') {
    return buildTrayKeyboardHalf(config, 'right', 'rear');
  }

  if (partId === 'tray_mouse_deck') {
    return buildTrayMouseDeck(config);
  }

  if (partId === 'mouse_wall_cradle') {
    // Form-fitting HyperX Pulsefire Haste 2 cradle sweeping cleanly up under its curved back shell (0.0 g supports)
    const backBaseY = 12.0;
    const floorH = 6.5;
    const plateH = 104.0;
    const { outerCup, innerPocket, frontTopY, cupTopZ } = buildPulsefireCradleCup(
      config,
      backBaseY,
      floorH,
      plateH
    );

    const spineWedge = new Sketcher('YZ', -42.0)
      .movePointerTo([0, 0])
      .lineTo([backBaseY, 0])
      .lineTo([backBaseY, floorH])
      .lineTo([6.5, plateH])
      .lineTo([0, plateH])
      .close()
      .extrude(84.0);
    const archW = 70.0;
    const archR = 26.0;
    const topHalfW = 26.0;
    const spineSilhouette = new Sketcher('XZ', -30.0)
      .movePointerTo([-archW * 0.5, 0])
      .lineTo([archW * 0.5, 0])
      .lineTo([topHalfW, plateH - archR])
      .tangentArcTo([0, plateH])
      .tangentArcTo([-topHalfW, plateH - archR])
      .lineTo([-archW * 0.5, 0])
      .close()
      .extrude(36.0);
    const leanBackPlate = intersectSolids(asValidSolid(spineWedge), asValidSolid(spineSilhouette));

    const body = fuseBatch([outerCup, leanBackPlate]);
    const cuts: ValidSolid[] = [innerPocket];

    // Gentle front comfort dip across upper lip while side cheeks hug rear shell flare
    cuts.push(
      roundedSlab(-16.0, frontTopY - 7.0, 32.0, 12.0, 6.0, cupTopZ - 3.0, cupTopZ + 4.0)
    );

    if (config.includeCradleTpuPad) {
      cuts.push(roundedSlab(-15.0, backBaseY + 0.4, 30.0, 8.0, 3.6, 4.6, floorH + 0.5));
    }

    // Two #8 cabinet flat-base domed-top wood screw seats cleanly above the 36.9 mm cradle cup
    const shankR = config.cabinetScrewShankMm * 0.5;
    const headR = config.cabinetScrewHeadDiaMm * 0.5;
    for (const sz of [50.0, 84.0]) {
      cuts.push(horizontalTeardropY(0, -2.0, backBaseY + 4.0, sz, shankR));
      cuts.push(horizontalTeardropY(0, 4.2, backBaseY + 12.0, sz, headR));
    }

    return measurePart('mouse_wall_cradle', cutBatch(body, cuts));
  }

  if (partId === 'mouse_cradle_tpu_pad') {
    // Flat-bottomed press-fit oval heel cushion w/ 45-deg bottom bevel (0.0 mm² standalone & 3MF overhang!)
    const makePadWire = (z: number, inset: number) => {
      const x0 = -14.8 + inset;
      const y0 = inset;
      const w = 29.6 - inset * 2;
      const d = 7.6 - inset * 2;
      const r = Math.max(1.5, 3.4 - inset);
      return new Sketcher('XY', z)
        .movePointerTo([x0 + r, y0])
        .lineTo([x0 + w - r, y0])
        .tangentArcTo([x0 + w, y0 + r])
        .lineTo([x0 + w, y0 + d - r])
        .tangentArcTo([x0 + w - r, y0 + d])
        .lineTo([x0 + r, y0 + d])
        .tangentArcTo([x0, y0 + d - r])
        .lineTo([x0, y0 + r])
        .tangentArcTo([x0 + r, y0])
        .close().wire;
    };
    const pad = asValidSolid(
      unwrap(loft([makePadWire(0, 0.5), makePadWire(0.5, 0), makePadWire(2.4, 0)], { ruled: true }))
    );
    return measurePart('mouse_cradle_tpu_pad', pad);
  }

  if (partId === 'tray_tpu_foot') {
    // Glue-free press-fit anti-slip TPU foot (prints flat pad-down on Z=0, 0.0 g supports)
    const rStem = (config.tpuFootSocketDiaMm + 0.2) * 0.5;
    const rPad = rStem + 1.2;
    const foot = fuseBatch([
      asValidSolid(cone(rPad - 0.6, rPad, 0.7, { at: [0, 0, 0] })),
      asValidSolid(cylinder(rPad, 1.5, { at: [0, 0, 0.7] })),
      asValidSolid(cylinder(rStem, 3.0, { at: [0, 0, 2.2] })),
      asValidSolid(cone(rStem, rStem + 0.35, 0.5, { at: [0, 0, 3.7] })),
      asValidSolid(cone(rStem + 0.35, rStem, 0.5, { at: [0, 0, 4.2] })),
      asValidSolid(cone(rStem, Math.max(1.2, rStem - 0.8), 0.8, { at: [0, 0, 5.0] })),
    ]);
    return measurePart('tray_tpu_foot', foot);
  }

  if (partId === 'test_kb_fit_frame') {
    // Shaved 1:1 NuPhy Air75 V2 validation slice: exact production Z-up orientation & minimal mid-wall spine
    const W = 14.0;
    const kbRightX = 10.0;
    const rawProf = buildTrayErgonomicProfile(0, W, totalD, frontH, kbStart, kbFrontH, rearH, false);
    const cuts: ValidSolid[] = [];
    cuts.push(
      buildSlopedKbBayCutter(
        -2.0,
        kbRightX,
        kbStart,
        kbEnd,
        totalD,
        kbFrontH,
        rearH,
        config.kbBayFrontFloorMm,
        true
      )
    );
    const midOpenLen = specs.kbSlotDepthMm - 36.0;
    if (midOpenLen > 20) {
      cuts.push(boxCorner(kbRightX + 2.0, midOpenLen, rearH + 6.0, { at: [-2.0, kbStart + 18.0, -2.0] }));
      cuts.push(boxCorner(W + 4.0, midOpenLen, rearH + 6.0, { at: [-2.0, kbStart + 18.0, 4.2] }));
    }
    const carved = cutBatch(rawProf, cuts);
    const trimY0 = kbStart - 4.2;
    const trimD = specs.kbSlotDepthMm + 8.4;
    const trimmed = intersectSolids(
      carved,
      boxCorner(W + 4.0, trimD, rearH + 6.0, { at: [-2.0, trimY0, -2.0] })
    );
    return measurePart('test_kb_fit_frame', asValidSolid(translate(trimmed, [0, -trimY0, 0])));
  }

  if (partId === 'test_kb_mid_profile') {
    // Full 14 mm mid-keyboard wrap-over profile gauge (wrist rest + front lip + 1 mm floor + tight-to-deck C-overhang)
    const sliceW = 14.0;
    const lipH = computeKbDeckLipHeights(config, sp);
    const base = fuseBatch([
      buildTrayErgonomicProfile(0, sliceW, totalD, frontH, kbStart, kbFrontH, rearH, false),
      buildRearBrowProtrusion(
        0,
        sliceW,
        kbEnd,
        totalD,
        rearH,
        browTopZ,
        false,
        L.rearBrowOverhangMm,
        false,
        lipH.overhangBottomRearZ,
        lipH.overhangBottomFrontZ
      ),
    ]);
    const cuts: ValidSolid[] = [];
    cuts.push(
      buildSlopedKbBayCutter(
        -2.0,
        sliceW + 2.0,
        kbStart,
        kbEnd,
        totalD,
        kbFrontH,
        rearH,
        config.kbBayFrontFloorMm,
        false,
        {
          overhangMm: L.rearBrowOverhangMm,
          bottomRearZ: lipH.overhangBottomRearZ,
          bottomFrontZ: lipH.overhangBottomFrontZ,
          leadInChamfer: 0.6,
        },
        lipH.frontLipStartZ
      )
    );

    if (hasVeneerPockets(config)) {
      const yWristOrigin = L.veneerFrontMarginMm;
      const slopeFrac = (yWristOrigin - 3.5) / (kbStart - 3.5);
      const zWristStart = frontH + slopeFrac * (kbFrontH - frontH);
      const wristPocket = roundedSlab(
        -4.0,
        -0.2,
        sliceW + 8.0,
        specs.wristTrueSurfaceDepthMm + 0.4,
        2.0,
        -specs.veneerPocketDepthMm,
        10.0
      );
      cuts.push(
        asValidSolid(
          translate(rotate(wristPocket, sp.wristSlopeDeg, { axis: [1, 0, 0] }), [0, yWristOrigin, zWristStart])
        )
      );
    }

    const carved = cutBatch(base, cuts);
    // Lay 14 mm cross-section flat on its side on Z_print = 0 for continuous perimeter wrap-over strength & 0.0 g supports
    const bedOriented = asValidSolid(
      translate(rotate(carved, -90, { axis: [0, 1, 0] }), [browTopZ, 0, 0])
    );
    return measurePart('test_kb_mid_profile', bedOriented);
  }

  if (partId === 'test_mouse_butt_gauge') {
    // Shaved 1:1 HyperX Pulsefire Haste 2 rear-curve cradle gauge in exact upright orientation (0.0 mm² overhang)
    const backBaseY = 4.2;
    const floorH = 2.4;
    const plateH = 104.0;
    const { outerCup, innerPocket, frontTopY, cupTopZ } = buildPulsefireCradleCup(
      config,
      backBaseY,
      floorH,
      plateH,
      3.2
    );
    const cuts: ValidSolid[] = [
      innerPocket,
      roundedSlab(-16.0, frontTopY - 7.0, 32.0, 12.0, 6.0, cupTopZ - 3.0, cupTopZ + 4.0),
      roundedSlab(-10.0, backBaseY + 0.6, 20.0, 7.2, 3.0, -2.0, floorH + 0.6),
    ];

    return measurePart('test_mouse_butt_gauge', cutBatch(outerCup, cuts));
  }

  if (partId === 'test_locating_male') {
    // Orientation-matched 1:1 Front 45° pyramidal male boss gauge printed flat on Z = 0
    const frontLoc = locs.front[0];
    const blockW = 14.0;
    const blockD = 16.0;
    const blockH = 14.5;
    const body = fuseBatch([
      boxCorner(blockW, blockD, blockH, { at: [0, 0, 0] }),
      locatingBossX(blockW, 1, blockD * 0.5, frontLoc.z, frontLoc.hy, frontLoc.hz, frontLoc.length),
    ]);
    // Top orientation alignment notch along +X edge so UP face is unambiguous when mating
    const upNotch = boxCorner(1.6, 2.4, 1.4, { at: [blockW - 2.4, blockD * 0.5 - 1.2, blockH - 1.0] });
    return measurePart('test_locating_male', cutBatch(body, [upNotch]));
  }

  if (partId === 'test_locating_female') {
    // Orientation-matched 4-tick 45° pyramidal locating socket bar printed flat on Z = 0 (0.00 / 0.05 / 0.10 / 0.15 mm)
    const frontLoc = locs.front[0];
    const clearances = [0.0, 0.05, 0.1, 0.15];
    const pitch = 16.0;
    const tickPitch = 1.6;
    const blockW = 12.0;
    const blockD = 64.0;
    const blockH = 14.5;
    const base = boxCorner(blockW, blockD, blockH, { at: [0, 0, 0] });
    const cuts: ValidSolid[] = [];

    clearances.forEach((clr, idx) => {
      const cy = 8.0 + idx * pitch;
      cuts.push(
        locatingSocketX(0, 1, cy, frontLoc.z, frontLoc.hy, frontLoc.hz, frontLoc.length, clr)
      );
      const yStart = cy - idx * (tickPitch * 0.5);
      for (let n = 0; n <= idx; n++) {
        cuts.push(
          boxCorner(1.8, 0.9, 1.6, {
            at: [0.8, yStart + n * tickPitch - 0.45, blockH - 1.1],
          })
        );
      }
    });

    return measurePart('test_locating_female', cutBatch(base, cuts));
  }

  // test_m2_screw_fixture: 3-tick M3 nut slots + 3-tick M3 countersinks + #8 cabinet + 3-tick Z=0 TPU sockets
  const parts: ValidSolid[] = [boxCorner(62.5, 12.0, 13.2, { at: [0, 0, 0] })];
  const cabTowerH = Math.max(16.2, 8.2 + config.cabinetScrewHeadDiaMm * 0.72);
  parts.push(boxCorner(16.0, 12.0, cabTowerH, { at: [62.5, 0, 0] }));
  const tpuSocketDias = [6.2, 6.4, 6.6];
  const tpuSocketCenters = [85.5, 99.5, 113.5];
  if (config.includeTrayTpuFeet) {
    const bossR = 5.6;
    parts.push(boxCorner(35.5, 10.0, 9.5, { at: [78.0, 1.0, 0] }));
    tpuSocketCenters.forEach((cx) => {
      parts.push(asValidSolid(cylinder(bossR, 9.5, { at: [cx, 6.0, 0] })));
    });
  }
  const base = fuseBatch(parts);
  const cuts: ValidSolid[] = [];

  // Visual divider notch separating Section A (M3 nut slots) from Section B (M3 countersinks)
  cuts.push(boxCorner(1.2, 2.5, 3.8, { at: [30.8, -0.5, 9.5] }));

  // Section A: 3x bottom-loaded captive M3 hex nut slots + horizontal teardrop M3 clearance bores (5.65 / 5.80 / 5.95 mm)
  [5.65, 5.8, 5.95].forEach((nf, idx) => {
    const cx = 6.0 + idx * 10.0;
    cuts.push(horizontalTeardropY(cx, -1.0, 13.0, 6.4, config.m3ClearanceDiaMm * 0.5));
    const nutSlot = captiveM3NutBottomSlotX(-1.375, 2.75, 0, 6.4, nf);
    const orientedY = rotate(nutSlot, 90, { axis: [0, 0, 1] });
    cuts.push(asValidSolid(translate(orientedY, [cx, 6.0, 0])));
    for (let n = 0; n <= idx; n++) {
      cuts.push(
        boxCorner(0.8, 1.8, 1.8, {
          at: [cx - idx * 0.8 + n * 1.6 - 0.4, -0.4, 11.8],
        })
      );
    }
  });

  // Section B: 3x horizontal teardrop M3 ISO 10642 90-deg countersinks + wrench access pockets (3.25 / 3.40 / 3.55 mm)
  [3.25, 3.4, 3.55].forEach((d, idx) => {
    const cx = 37.5 + idx * 9.5;
    const cs = horizontalM3CountersunkX(0, 0, 0, d * 0.5, 9.5, 1, 4.0);
    const orientedY = rotate(cs, 90, { axis: [0, 0, 1] });
    cuts.push(asValidSolid(translate(orientedY, [cx, 3.5, 6.4])));
    for (let n = 0; n <= idx; n++) {
      cuts.push(
        boxCorner(0.8, 1.8, 1.8, {
          at: [cx - idx * 0.8 + n * 1.6 - 0.4, -0.4, 11.8],
        })
      );
    }
  });

  // Section C: 1x horizontal teardrop #8 cabinet screw shank + flat-base head seat (exact 4.2 mm wall plate)
  cuts.push(horizontalTeardropY(70.5, -1.0, 13.0, 7.2, config.cabinetScrewShankMm * 0.5));
  cuts.push(horizontalTeardropY(70.5, 4.2, 13.0, 7.2, config.cabinetScrewHeadDiaMm * 0.5));

  // Section D: 3x underside Z=0 TPU foot biconical detent press-fit sockets (6.2 / 6.4 / 6.6 mm) w/ 1-3 top boss ticks
  if (config.includeTrayTpuFeet) {
    tpuSocketDias.forEach((dia, idx) => {
      const cx = tpuSocketCenters[idx];
      cuts.push(tpuFootSocketCut(cx, 6.0, dia));
      for (let n = 0; n <= idx; n++) {
        cuts.push(
          boxCorner(0.8, 1.8, 1.6, {
            at: [cx - idx * 0.8 + n * 1.6 - 0.4, 1.2, 8.2],
          })
        );
      }
    });
  }

  return measurePart('test_m2_screw_fixture', cutBatch(base, cuts));
}
