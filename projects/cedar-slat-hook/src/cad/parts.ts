import {
  box,
  cutAllBisect,
  fuseAllBisect,
  getBounds,
  isValid,
  measureVolume,
  rotate,
  Sketcher,
  translate,
  unwrap,
  type ValidSolid,
} from 'brepjs';
import type { PartBBox } from '@cad-studio/cad-core';
import { type CedarSlatHookConfig, computeDerivedSpecs } from './params';

export type PartId =
  | 'hook_body'
  | 'spring_back'
  | 'square_pin'
  | 'lock_wedge'
  | 'test_fit_coupon';

export interface BuiltPart {
  id: PartId;
  solid: ValidSolid;
  volumeMm3: number;
  bbox: PartBBox;
}

export function getActivePartIds(): PartId[] {
  return ['hook_body', 'spring_back', 'square_pin', 'lock_wedge', 'test_fit_coupon'];
}

function asValidSolid(shape: unknown): ValidSolid {
  return shape as ValidSolid;
}

function fuseBatch(shapes: ValidSolid[]): ValidSolid {
  if (shapes.length === 1) return shapes[0];
  return unwrap(fuseAllBisect(shapes)).shape;
}

function cutBatch(base: ValidSolid, tools: ValidSolid[]): ValidSolid {
  if (tools.length === 0) return base;
  return unwrap(cutAllBisect(base, tools)).shape;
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
 * Maps an extruded XY profile (where u = Y_design, v = Z_design, w = 0..W)
 * into design coords: (X_d = w - W/2, Y_d = u, Z_d = v).
 */
function yzExtrudeToDesign(shape: unknown, widthMm: number): ValidSolid {
  const s1 = rotate(asValidSolid(shape), 90, { axis: [1, 0, 0] }); // (u, -w, v)
  const s2 = rotate(s1, 90, { axis: [0, 0, 1] }); // (w, u, v)
  return asValidSolid(translate(s2, [-widthMm * 0.5, 0, 0]));
}

/**
 * Builds a horizontal square through-slot cutter along Y centered at (cx, cz),
 * plus optional 45° entry/exit rim chamfers at yRear and yFront.
 * Uses only orthogonal boxes and 45°-rotated boxes to avoid sliver faces.
 */
function squareSlotWithChamfersAlongY(
  slotSize: number,
  yCutStart: number,
  yCutEnd: number,
  cx: number,
  cz: number,
  chamferFacesY?: [number, number],
  chamferSize = 0.4
): ValidSolid[] {
  const half = slotSize * 0.5;
  const len = yCutEnd - yCutStart;
  const tools: ValidSolid[] = [
    asValidSolid(box(slotSize, len, slotSize, { at: [cx, (yCutStart + yCutEnd) * 0.5, cz] })),
  ];

  if (chamferFacesY && chamferSize > 0.05) {
    // 45° square prism of side s = chamferSize * sqrt(2) centered on each slot edge
    // removes an exact chamferSize × chamferSize 45° bevel.
    const s = chamferSize * Math.SQRT2;
    const edgeSpan = slotSize + s;
    for (const fy of chamferFacesY) {
      // Top & bottom edges (along X) -> rotate 45° about X
      const topB = rotate(asValidSolid(box(edgeSpan, s, s, { at: [0, 0, 0] })), 45, {
        axis: [1, 0, 0],
      });
      tools.push(asValidSolid(translate(topB, [cx, fy, cz + half])));
      const botB = rotate(asValidSolid(box(edgeSpan, s, s, { at: [0, 0, 0] })), 45, {
        axis: [1, 0, 0],
      });
      tools.push(asValidSolid(translate(botB, [cx, fy, cz - half])));

      // Left & right edges (along Z) -> rotate 45° about Z
      const leftB = rotate(asValidSolid(box(s, s, edgeSpan, { at: [0, 0, 0] })), 45, {
        axis: [0, 0, 1],
      });
      tools.push(asValidSolid(translate(leftB, [cx - half, fy, cz])));
      const rightB = rotate(asValidSolid(box(s, s, edgeSpan, { at: [0, 0, 0] })), 45, {
        axis: [0, 0, 1],
      });
      tools.push(asValidSolid(translate(rightB, [cx + half, fy, cz])));
    }
  }

  return tools;
}

/**
 * Builds hook_body in design coordinates with a horizontal square through-slot,
 * then rotates -90° about Y so X_d = -W/2 sits flat on Z_print = 0 (0.00 g supports).
 * Check: R_y(-90): (x, y, z) -> (-z, y, x). Then + [0, 0, W/2] -> (-Z_d, Y_d, X_d + W/2).
 */
function buildHookBody(config: CedarSlatHookConfig): ValidSolid {
  const specs = computeDerivedSpecs(config);
  const W = config.hookWidthMm;
  const saddleH = specs.saddleH;
  const axisZ = specs.axisZ;
  const saddleRearY = specs.saddleRearY;

  const tipRadius = 3.9;
  const tipOuterY = config.hookReachMm;
  const tipCenterY = tipOuterY - tipRadius;
  const tipInnerY = tipOuterY - 2 * tipRadius;
  const tipPeakZ = -35.6 + config.hookTipHeightMm;
  const tipCenterZ = tipPeakZ - tipRadius;
  const innerCradleEndZ = Math.min(tipCenterZ - 0.5, tipCenterZ - 2.0);
  const outerBezierMidY = 14.0 + (tipOuterY - 14.0) * 0.5;

  const rawProfile = new Sketcher('XY', 0)
    .movePointerTo([6.0, -25.0])
    .cubicBezierCurveTo(
      [tipInnerY, innerCradleEndZ],
      [8.0, -33.5],
      [Math.max(9.0, tipInnerY - 1.5), -32.5]
    )
    .lineTo([tipInnerY, tipCenterZ])
    .threePointsArcTo(
      [tipCenterY, tipPeakZ],
      [tipCenterY - tipRadius * Math.SQRT1_2, tipCenterZ + tipRadius * Math.SQRT1_2]
    )
    .threePointsArcTo(
      [tipOuterY, tipCenterZ],
      [tipCenterY + tipRadius * Math.SQRT1_2, tipCenterZ + tipRadius * Math.SQRT1_2]
    )
    .cubicBezierCurveTo([14.0, -50.0], [tipOuterY, -47.0], [outerBezierMidY, -50.0])
    .lineTo([0.0, -50.0])
    .lineTo([0.0, -40.0])
    .lineTo([0.5, -39.0])
    .lineTo([0.5, -12.0])
    .lineTo([0.0, -11.0])
    .lineTo([0.0, 0.0])
    .lineTo([saddleRearY + 1.5, 0.0])
    .lineTo([saddleRearY, 1.5])
    .lineTo([saddleRearY, saddleH - 1.5])
    .lineTo([saddleRearY + 1.5, saddleH])
    .lineTo([4.8, saddleH])
    .lineTo([6.0, saddleH - 1.2])
    .close()
    .extrude(W);

  let body = yzExtrudeToDesign(rawProfile, W);

  // Horizontal square through-slot along +Y_d centered at (X_d = 0, Z_d = axisZ)
  // with 0.4 mm 45° entry/exit chamfers at rear (saddleRearY) and front (+6.0).
  const slotCutters = squareSlotWithChamfersAlongY(
    specs.slotSizeMm,
    saddleRearY - 2.0,
    8.0,
    0,
    axisZ,
    [saddleRearY, 6.0],
    0.4
  );
  body = cutBatch(body, slotCutters);

  // Rotate into Z-up print orientation (flat on side X_d = -W/2 -> Z_print = 0)
  const printed = rotate(body, -90, { axis: [0, 1, 0] });
  return asValidSolid(translate(printed, [0, 0, W * 0.5]));
}

/**
 * Builds the detached spring_back rear leaf-spring toggle bar flat on its side:
 * extruded directly along +Z (z_p = 0..wingH) so both 1.15 mm compliant leaf springs
 * print with continuous XY perimeters and 0.00 g supports!
 * Includes a central horizontal square through-socket matching hook_body.
 */
function buildSpringBack(config: CedarSlatHookConfig): ValidSolid {
  const specs = computeDerivedSpecs(config);
  const W = config.hookWidthMm;
  const boardMin = Math.min(config.boardThickMinMm, config.boardThickMaxMm);
  const wingH = specs.wingH;
  const toggleHalfLen = specs.toggleHalfLen;
  const hubHalfW = W * 0.5 + 0.4;
  const hubFrontY = specs.hubFrontY;
  const beamFrontY = specs.beamFrontY;
  const beamRearY = specs.beamRearY;

  const springThick = 1.15;
  const rTip = springThick * 0.5;
  const springRootX = W * 0.5 + 0.6;
  const springTipX = toggleHalfLen - 1.4;
  const springTipFrontY = Math.max(hubFrontY + 1.4, -(boardMin - 0.5));
  const cTipY = springTipFrontY - rTip;

  const dx = springTipX - springRootX;
  const dy = cTipY - hubFrontY;
  const segLen = Math.hypot(dx, dy);
  const ux = dx / segLen;
  const uy = dy / segLen;
  const nx = -uy;
  const ny = ux;

  const frontRootX = springRootX + nx * rTip;
  const frontRootY = hubFrontY + ny * rTip;
  const frontTipX = springTipX + nx * rTip;
  const frontTipY = cTipY + ny * rTip;
  const tipMidX = springTipX + ux * rTip;
  const tipMidY = cTipY + uy * rTip;
  const backTipX = springTipX - nx * rTip;
  const backTipY = cTipY - ny * rTip;
  const backRootX = springRootX + 1.4;
  const tSlot = (backRootX - springRootX + nx * rTip) / ux;
  const backRootY = Math.max(beamFrontY + 0.45, hubFrontY - ny * rTip + uy * Math.max(0.5, tSlot));

  const wingXY = asValidSolid(
    new Sketcher('XY', 0)
      .movePointerTo([-(toggleHalfLen - 1.2), beamRearY])
      .lineTo([toggleHalfLen - 1.2, beamRearY])
      .lineTo([toggleHalfLen, beamRearY + 1.2])
      .lineTo([toggleHalfLen, beamFrontY])
      .lineTo([backRootX, beamFrontY])
      .lineTo([backRootX, backRootY])
      .lineTo([backTipX, backTipY])
      .threePointsArcTo([frontTipX, frontTipY], [tipMidX, tipMidY])
      .lineTo([frontRootX, frontRootY])
      .lineTo([hubHalfW, hubFrontY])
      .lineTo([-hubHalfW, hubFrontY])
      .lineTo([-frontRootX, frontRootY])
      .lineTo([-frontTipX, frontTipY])
      .threePointsArcTo([-backTipX, backTipY], [-tipMidX, tipMidY])
      .lineTo([-backRootX, backRootY])
      .lineTo([-backRootX, beamFrontY])
      .lineTo([-toggleHalfLen, beamFrontY])
      .lineTo([-toggleHalfLen, beamRearY + 1.2])
      .close()
      .extrude(wingH)
  );

  // Central horizontal square through-socket centered at (X = 0, Z = wingH * 0.5)
  const slotCutters = squareSlotWithChamfersAlongY(
    specs.slotSizeMm,
    beamRearY - 2.0,
    hubFrontY + 2.0,
    0,
    wingH * 0.5,
    [beamRearY, hubFrontY],
    0.35
  );

  return cutBatch(wingXY, slotCutters);
}

/**
 * Builds the flat-printed square split-pin bar (`z = 0..pinSizeMm`, 0.00 g supports).
 * Continuous XY perimeters wrap around the rear T-stop flange, solid square shank,
 * and twin barbed split tines with a rounded root and internal wedge-detent bumps.
 */
function buildSquarePin(config: CedarSlatHookConfig): ValidSolid {
  const specs = computeDerivedSpecs(config);
  const pinSize = config.pinSizeMm;
  const pinHalf = pinSize * 0.5;
  const flangeHalf = Math.min(specs.wingH - 0.2, 10.2) * 0.5;
  const flangeRearY = specs.pinFlangeRearY;
  const beamRearY = specs.beamRearY;
  const slotHalf = 0.9; // 1.80 mm central split slot
  const splitRootY = -4.0;
  const neckStartY = 0.0;
  const neckOuterX = pinHalf - 0.25;
  const barbY = 6.0;
  const barbLandEndY = 8.4;
  const barbOuterX = pinHalf + 0.35;
  const tipY = 11.2;
  const tipInnerX = slotHalf + 0.1;
  const tipOuterX = Math.max(tipInnerX + 0.55, barbOuterX - (tipY - barbLandEndY) * 0.72);
  // Inner detent bumps at Y = +8.8 (+0.25 mm inward) receive the wedge detent pockets
  const detY0 = 8.2;
  const detMidY = 8.8;
  const detY1 = 9.4;
  const detInX = slotHalf - 0.25;

  const pinProfile = asValidSolid(
    new Sketcher('XY', 0)
      // Rear T-stop flange (chamfered back corners)
      .movePointerTo([-(flangeHalf - 0.6), flangeRearY])
      .lineTo([flangeHalf - 0.6, flangeRearY])
      .lineTo([flangeHalf, flangeRearY + 0.6])
      .lineTo([flangeHalf, beamRearY])
      // Right solid square shank
      .lineTo([pinHalf, beamRearY])
      .lineTo([pinHalf, neckStartY - 0.35])
      // Step inward 0.25 mm along flex neck inside hook_body slot
      .lineTo([neckOuterX, neckStartY])
      .lineTo([neckOuterX, barbY - 0.05])
      // Sharp 90° locking barb shoulder at hook_body front face (Y = +6.0)
      .lineTo([barbOuterX, barbY])
      .lineTo([barbOuterX, barbLandEndY])
      // 45° insertion lead-in chamfer to tip
      .lineTo([tipOuterX, tipY])
      .lineTo([tipInnerX, tipY])
      // Right tine inner wall with wedge detent bump at Y = +8.8
      .lineTo([slotHalf, tipY - 0.25])
      .lineTo([slotHalf, detY1])
      .lineTo([detInX, detMidY])
      .lineTo([slotHalf, detY0])
      // Split root semicircle centered at (0, splitRootY)
      .lineTo([slotHalf, splitRootY])
      .threePointsArcTo([-slotHalf, splitRootY], [0, splitRootY - slotHalf])
      // Left tine inner wall with wedge detent bump at Y = +8.8
      .lineTo([-slotHalf, detY0])
      .lineTo([-detInX, detMidY])
      .lineTo([-slotHalf, detY1])
      .lineTo([-slotHalf, tipY - 0.25])
      .lineTo([-tipInnerX, tipY])
      // Left tine outer tip bevel, barb land, sharp 90° shoulder & flex neck
      .lineTo([-tipOuterX, tipY])
      .lineTo([-barbOuterX, barbLandEndY])
      .lineTo([-barbOuterX, barbY])
      .lineTo([-neckOuterX, barbY - 0.05])
      .lineTo([-neckOuterX, neckStartY])
      .lineTo([-pinHalf, neckStartY - 0.35])
      // Left solid square shank back to rear flange
      .lineTo([-pinHalf, beamRearY])
      .lineTo([-flangeHalf, beamRearY])
      .lineTo([-flangeHalf, flangeRearY + 0.6])
      .close()
      .extrude(pinSize)
  );

  return pinProfile;
}

/**
 * Builds the flat-printed front-driven locking wedge (`z = 0..wedgeHeightMm`, 0.00 g supports).
 * Drives into the square_pin split slot from the front (+Y -> -Y), flaring both barbed
 * tines outward behind hook_body's front face and snapping into the Y = +8.8 detent bumps.
 */
function buildLockWedge(config: CedarSlatHookConfig): ValidSolid {
  const specs = computeDerivedSpecs(config);
  const wedgeH = specs.wedgeHeightMm;
  const noseStartY = 3.0;
  const noseEndY = 6.0;
  const shankEndY = 11.2;
  const capEndY = 14.8;
  const noseHalf = 0.65;
  const shankHalf = 0.9 + config.wedgeSpreadMm;
  const detY0 = 8.1;
  const detMidY = 8.8;
  const detY1 = 9.5;
  const detPocketHalf = Math.max(0.55, shankHalf - 0.3);
  const capHalf = 5.0; // 10.0 mm wide thumb cap / pull lip
  const gripNotchHalf = 4.2; // 0.8 mm undercut grip notches

  const wedgeProfile = asValidSolid(
    new Sketcher('XY', 0)
      .movePointerTo([-noseHalf, noseStartY])
      .lineTo([noseHalf, noseStartY])
      // Lead-in wedge taper flares barbs open as wedge seats to Y = 6.0
      .lineTo([shankHalf, noseEndY])
      // Parallel locking shank with twin detent pockets at Y = +8.8
      .lineTo([shankHalf, detY0])
      .lineTo([detPocketHalf, detMidY])
      .lineTo([shankHalf, detY1])
      .lineTo([shankHalf, shankEndY])
      // Thumb cap with 0.8 mm grip notches for tool-free removal
      .lineTo([gripNotchHalf, shankEndY + 0.35])
      .lineTo([gripNotchHalf, shankEndY + 1.2])
      .lineTo([capHalf, shankEndY + 1.6])
      .lineTo([capHalf, capEndY - 0.9])
      .lineTo([capHalf - 0.9, capEndY])
      .lineTo([-(capHalf - 0.9), capEndY])
      .lineTo([-capHalf, capEndY - 0.9])
      .lineTo([-capHalf, shankEndY + 1.6])
      .lineTo([-gripNotchHalf, shankEndY + 1.2])
      .lineTo([-gripNotchHalf, shankEndY + 0.35])
      .lineTo([-shankHalf, shankEndY])
      // Left parallel locking shank + detent pocket
      .lineTo([-shankHalf, detY1])
      .lineTo([-detPocketHalf, detMidY])
      .lineTo([-shankHalf, detY0])
      .lineTo([-shankHalf, noseEndY])
      .close()
      .extrude(wedgeH)
  );

  return wedgeProfile;
}

/**
 * Compact orientation-matched pre-print fit calibration coupon (Z-up ready, 0.00 g supports).
 * 54 × 16 × 12 mm horizontal bar with 3 stepped horizontal square through-slots oriented along
 * Y_print (matching hook_body & spring_back), tagged with 1 / 2 / 3 tactile top dashes:
 *   1 dash:  slotClearanceMm - 0.05 mm
 *   2 dashes: slotClearanceMm (nominal)
 *   3 dashes: slotClearanceMm + 0.05 mm
 */
function buildTestFitCoupon(config: CedarSlatHookConfig): ValidSolid {
  const plateLen = 54;
  const plateW = 16;
  const plateH = 12;

  const base = asValidSolid(box(plateLen, plateW, plateH, { at: [0, 0, plateH * 0.5] }));
  const xs = [-17, 0, 17];
  const dashes: ValidSolid[] = [];
  for (let i = 0; i < 3; i++) {
    const count = i + 1;
    const span = (count - 1) * 2.4;
    for (let d = 0; d < count; d++) {
      const dx = xs[i] - span * 0.5 + d * 2.4;
      dashes.push(asValidSolid(box(1.2, 4.0, 0.8, { at: [dx, -plateW * 0.5 + 3.2, plateH + 0.2] })));
    }
  }

  const coupon = fuseBatch([base, ...dashes]);
  const deltas = [-0.05, 0, 0.05];
  const cutters: ValidSolid[] = [];
  for (let i = 0; i < 3; i++) {
    const clr = Math.max(0.06, config.slotClearanceMm + deltas[i]);
    const slotSize = Number((config.pinSizeMm + clr * 2).toFixed(3));
    cutters.push(
      ...squareSlotWithChamfersAlongY(
        slotSize,
        -plateW * 0.5 - 2.0,
        plateW * 0.5 + 2.0,
        xs[i],
        plateH * 0.5,
        [-plateW * 0.5, plateW * 0.5],
        0.35
      )
    );
  }

  return cutBatch(coupon, cutters);
}

export function buildPartById(config: CedarSlatHookConfig, partId: PartId): BuiltPart {
  if (partId === 'hook_body') {
    return measurePart('hook_body', buildHookBody(config));
  }
  if (partId === 'spring_back') {
    return measurePart('spring_back', buildSpringBack(config));
  }
  if (partId === 'square_pin') {
    return measurePart('square_pin', buildSquarePin(config));
  }
  if (partId === 'lock_wedge') {
    return measurePart('lock_wedge', buildLockWedge(config));
  }
  return measurePart('test_fit_coupon', buildTestFitCoupon(config));
}
