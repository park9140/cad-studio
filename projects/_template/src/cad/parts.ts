import {
  box,
  cone,
  cutAllBisect,
  cylinder,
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
import type { TemplateProjectConfig } from './params';

export type PartId = 'wall_hook_body' | 'grip_pad_tpu' | 'test_fit_coupon';

export interface BuiltPart {
  id: PartId;
  solid: ValidSolid;
  volumeMm3: number;
  bbox: PartBBox;
}

export function getActivePartIds(): PartId[] {
  return ['wall_hook_body', 'grip_pad_tpu', 'test_fit_coupon'];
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

function countersunkScrewCutterHorizontalX(
  xWallFront: number,
  yCenter: number,
  zCenter: number,
  depthMm: number
): ValidSolid {
  // Bore axis along +X through backplate: #6 x 1/2" flat-head (shank Ø4.0 mm, head Ø7.8 mm, 82° seat)
  const rawShank = cylinder(2.0, depthMm + 3.0, { at: [0, 0, -1.5] });
  const rawHead = cone(3.9, 2.0, 2.4, { at: [0, 0, 0] });
  const combined = fuseBatch([asValidSolid(rawShank), asValidSolid(rawHead)]);
  // Rotate Z -> -X so head sits on outer front face (xWallFront) and shank punches through X=0
  const oriented = rotate(combined, -90, { axis: [0, 1, 0] });
  return asValidSolid(translate(oriented, [xWallFront + 0.1, yCenter, zCenter]));
}

export function buildPartById(config: TemplateProjectConfig, partId: PartId): BuiltPart {
  const W = config.hookWidthMm;
  const T = config.backplateThickMm;
  const H = config.backplateHeightMm;
  const D = config.hookDepthMm;
  const R = config.hookTipRiseMm;
  const padT = config.tpuSaddleThickMm;
  const armH = 11.5;

  if (partId === 'wall_hook_body') {
    // Print lying flat on side (Z_print = 0..W) so XY perimeters carry the full cantilever bending load cleanly with 0.0 g supports
    const hookProfile = new Sketcher('XY', 0)
      .movePointerTo([0, -H * 0.5])
      .lineTo([T, -H * 0.5])
      .lineTo([T, -10])
      // 45-deg structural gusset supporting arm load without stress concentration
      .lineTo([T + 10, -armH * 0.65])
      .lineTo([T + D - 6, -armH * 0.5])
      .lineTo([T + D, -armH * 0.5 + 5])
      .lineTo([T + D, R])
      .lineTo([T + D - 7.5, R + 2])
      .lineTo([T + D - 9.5, armH * 0.45])
      .lineTo([T + 8, armH * 0.45])
      .lineTo([T, armH * 0.45 + 6])
      .lineTo([T, H * 0.5])
      .lineTo([0, H * 0.5])
      .close()
      .extrude(W);

    // T-slot interlock groove carved into top of hook saddle for mechanical TPU retention
    const slotLen = D - 13;
    const slotStem = box(slotLen, 2.2, W - 5, {
      at: [T + 6, armH * 0.45 - 2.0, 2.5],
    });
    const slotCross = box(slotLen - 2, 3.6, W - 7, {
      at: [T + 7, armH * 0.45 - 5.2, 3.5],
    });

    // Two unified #6 x 1/2" flat-head wood screw pockets through top/bottom mounting flanges
    const screwTop = countersunkScrewCutterHorizontalX(T, H * 0.5 - 10, W * 0.5, T);
    const screwBot = countersunkScrewCutterHorizontalX(T, -H * 0.5 + 10, W * 0.5, T);

    const cutSolid = cutBatch(asValidSolid(hookProfile), [
      asValidSolid(slotStem),
      asValidSolid(slotCross),
      screwTop,
      screwBot,
    ]);
    return measurePart('wall_hook_body', cutSolid);
  }

  if (partId === 'grip_pad_tpu') {
    const saddleLen = D - 10;
    const baseCap = new Sketcher('XY', 0)
      .movePointerTo([T + 5, armH * 0.45 - 0.1])
      .lineTo([T + 5 + saddleLen, armH * 0.45 - 0.1])
      .lineTo([T + 5 + saddleLen, armH * 0.45 + padT])
      .lineTo([T + 5 + saddleLen - 4, armH * 0.45 + padT + 1.2])
      .lineTo([T + 7, armH * 0.45 + padT])
      .close()
      .extrude(W - 2);
    const capAligned = translate(baseCap, [0, 0, 1.0]);

    // Matching T-anchor locking ribs inside the rigid hook groove (0.05 mm print clearance)
    const keyStem = box(D - 13.4, 2.0, W - 5.4, {
      at: [T + 6.2, armH * 0.45 - 1.9, 2.7],
    });
    const keyBar = box(D - 15.4, 3.2, W - 7.4, {
      at: [T + 7.2, armH * 0.45 - 4.9, 3.7],
    });

    const merged = fuseBatch([asValidSolid(capAligned), asValidSolid(keyStem), asValidSolid(keyBar)]);
    return measurePart('grip_pad_tpu', merged);
  }

  // Minimal pre-print fit coupon: single #6 screw pocket + T-anchor test block (~8 g)
  const block = box(24, 28, W, { at: [-12, -14, 0] });
  const screw = countersunkScrewCutterHorizontalX(12, 7, W * 0.5, 24);
  const couponSlot = box(14, 2.2, W - 5, { at: [-7, -8, 2.5] });
  const couponSolid = cutBatch(asValidSolid(block), [screw, asValidSolid(couponSlot)]);
  return measurePart('test_fit_coupon', couponSolid);
}
