import type {
  AssemblyPartPlacement,
  AssemblyPhaseInfo,
  BedJobSpec,
  BedPlacement,
  ReferenceSolidBox,
} from '@cad-studio/cad-core';
import { type CedarSlatHookConfig, computeDerivedSpecs } from './params';
import type { PartId } from './parts';

/**
 * Three.js Y-up coordinate mapping from Design coords (X_d along slats, Y_d out into room, Z_d up):
 *   X_3 = -X_d
 *   Y_3 = +Z_d
 *   Z_3 = +Y_d
 * Proper right-handed rotation (det = +1): cedar wall sits at Z_3 <= 0, hook projects toward +Z_3.
 */
export function getReferenceSolids(config: CedarSlatHookConfig): ReferenceSolidBox[] {
  const t = config.previewBoardThickMm;
  const g = config.previewGapMm;
  const spacing = 62;
  const wallW = Math.max(160, config.quantity * spacing + 110);

  return [
    {
      key: 'lower-cedar-board',
      size: [wallW, 89, t],
      position: [0, -44.5, -t * 0.5],
      colorHex: '#9a5b32',
      opacity: 0.42,
    },
    {
      key: 'upper-cedar-board',
      size: [wallW, 50, t],
      position: [0, g + 25, -t * 0.5],
      colorHex: '#a9673b',
      opacity: 0.42,
    },
    {
      key: 'rear-drywall',
      size: [wallW, 160, 8],
      position: [0, -15, -(t + config.wallStandoffMm + 4)],
      colorHex: '#334155',
      opacity: 0.28,
    },
  ];
}

export function getAssemblyPlacements(
  config: CedarSlatHookConfig
): AssemblyPartPlacement<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const W = config.hookWidthMm;
  const spacing = 62;
  const xStart = -((config.quantity - 1) * spacing) * 0.5;
  const thetaRad = (config.latchAngleDeg * Math.PI) / 180;
  const wedgePullZ = (1 - config.wedgeInsertPct / 100) * 14;
  const placements: AssemblyPartPlacement<PartId>[] = [];

  for (let i = 0; i < config.quantity; i++) {
    const xCenter = xStart + i * spacing;

    // hook_body print coords: (x_p, y_p, z_p) = (-Z_d, Y_d, X_d + W/2)
    // R_y(-π/2) * R_z(-π/2) + [xCenter + W/2, 0, 0] -> (xCenter - X_d, Z_d, Y_d)
    placements.push({
      key: `hook-${i}`,
      partId: 'hook_body',
      materialKey: 'rigid',
      position: [xCenter + W * 0.5, 0, 0],
      rotation: [0, -Math.PI * 0.5, -Math.PI * 0.5],
      explodeOffset: [0, 0, 14],
      phaseStep: 3,
      mountOffset: [0, 0, 34],
    });

    // spring_back print coords: flat in XY (x_p=X_d, y_p=Y_d, z_p=0..wingH).
    // Three.js Euler XYZ [-π/2, θ, π] maps (x, y, z) -> (-x cos θ + z sin θ, x sin θ + z cos θ, y).
    // Pivot offset keeps z_p = wingH/2 dead-centered on (xCenter, axisZ) for all θ.
    placements.push({
      key: `spring-${i}`,
      partId: 'spring_back',
      materialKey: 'accent',
      position: [
        xCenter - specs.wingH * 0.5 * Math.sin(thetaRad),
        specs.axisZ - specs.wingH * 0.5 * Math.cos(thetaRad),
        0,
      ],
      rotation: [-Math.PI * 0.5, thetaRad, Math.PI],
      explodeOffset: [0, 0, -24],
      phaseStep: 3,
      mountOffset: [0, 0, -32],
    });

    // square_pin print coords: flat in XY (x_p=X_d, y_p=Y_d, z_p=0..pinSizeMm).
    // Same Euler [-π/2, 0, π] maps (x, y, z) -> (-x, z, y).
    placements.push({
      key: `pin-${i}`,
      partId: 'square_pin',
      materialKey: 'accent',
      position: [xCenter, specs.axisZ - config.pinSizeMm * 0.5, 0],
      rotation: [-Math.PI * 0.5, 0, Math.PI],
      explodeOffset: [0, 0, -38],
      phaseStep: 2,
      mountOffset: [0, 0, -44],
    });

    // lock_wedge print coords: flat in XY (x_p=X_d, y_p=Y_d, z_p=0..wedgeHeightMm).
    // Drives in from front (+Z_3) into the split pin slot to flare locking barbs open.
    placements.push({
      key: `wedge-${i}`,
      partId: 'lock_wedge',
      materialKey: 'accent',
      position: [xCenter, specs.axisZ - specs.wedgeHeightMm * 0.5, wedgePullZ],
      rotation: [-Math.PI * 0.5, 0, Math.PI],
      explodeOffset: [0, 0, 34],
      phaseStep: 4,
      mountOffset: [0, 0, 42],
    });
  }

  placements.push({
    key: 'fit-coupon',
    partId: 'test_fit_coupon',
    materialKey: 'rigid',
    position: [xStart - 64, -42, 20],
    rotation: [0, 0, 0],
    explodeOffset: [-18, 0, 12],
    phaseStep: 1,
  });

  return placements;
}

export function getBedJobs(config: CedarSlatHookConfig): BedJobSpec<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const hookFootX = 50 + specs.saddleH;
  const hookFootY = config.hookReachMm + Math.abs(specs.saddleRearY);
  const springFootX = specs.toggleHalfLen * 2;
  const setCellX = Math.max(hookFootX + 18, springFootX + 28, 86);
  const setCellY = Math.max(hookFootY + 46, 102);
  const cols = Math.max(1, Math.floor((specs.printer.bedXMm - 16) / setCellX));
  const rows = Math.max(1, Math.ceil(specs.setsPerPlate / cols));

  const gridW = cols * setCellX;
  const gridH = rows * setCellY;
  const xOrigin = -gridW * 0.5 + setCellX * 0.5;
  const yOrigin = -gridH * 0.5 + setCellY * 0.5;

  const boardMin = Math.min(config.boardThickMinMm, config.boardThickMaxMm);
  const springFrontY = Math.max(specs.hubFrontY + 1.4, -(boardMin - 0.5));
  const springDepthY = springFrontY - specs.beamRearY;
  const springMidY = (springFrontY + specs.beamRearY) * 0.5;

  const pinLen = 11.2 - specs.pinFlangeRearY;
  const pinMidY = (11.2 + specs.pinFlangeRearY) * 0.5;
  const pinWidth = Math.min(specs.wingH - 0.2, 10.2);

  const wedgeLen = 14.8 - 3.0;
  const wedgeMidY = (14.8 + 3.0) * 0.5;

  const batchPlacements: BedPlacement<PartId>[] = [];
  for (let idx = 0; idx < specs.setsPerPlate; idx++) {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const cx = xOrigin + c * setCellX;
    const cy = yOrigin + r * setCellY;

    // hook_body print bbox spans X ∈ [-saddleH, +50], Y ∈ [saddleRearY, hookReachMm]
    const hookOffsetX = (50 - specs.saddleH) * 0.5;
    const hookOffsetY = (config.hookReachMm + specs.saddleRearY) * 0.5;
    const hookCenterY = cy + setCellY * 0.5 - 5 - hookFootY * 0.5;
    batchPlacements.push({
      key: `bed-hook-${idx}`,
      partId: 'hook_body',
      materialKey: 'rigid',
      position: [cx - hookOffsetX, hookCenterY - hookOffsetY, 0],
    });

    // spring_back sits flat below hook_body (>= 8 mm gap)
    const springCenterY = hookCenterY - hookFootY * 0.5 - 8 - springDepthY * 0.5;
    batchPlacements.push({
      key: `bed-spring-${idx}`,
      partId: 'spring_back',
      materialKey: 'accent',
      position: [cx, springCenterY - springMidY, 0],
    });

    // square_pin + lock_wedge sit rotated 90° side-by-side below spring_back (>= 8 mm gap)
    const pinRowY = springCenterY - springDepthY * 0.5 - 8 - pinWidth * 0.5;
    const pinWedgeSpan = pinLen + 8 + wedgeLen;
    const pinCenterX = cx - pinWedgeSpan * 0.5 + pinLen * 0.5;
    const wedgeCenterX = pinCenterX + pinLen * 0.5 + 8 + wedgeLen * 0.5;

    // R_z(+π/2): local (x, y) -> (-y, x)
    batchPlacements.push({
      key: `bed-pin-${idx}`,
      partId: 'square_pin',
      materialKey: 'accent',
      position: [pinCenterX + pinMidY, pinRowY, 0],
      rotation: [0, 0, Math.PI * 0.5],
    });

    batchPlacements.push({
      key: `bed-wedge-${idx}`,
      partId: 'lock_wedge',
      materialKey: 'accent',
      position: [wedgeCenterX + wedgeMidY, pinRowY, 0],
      rotation: [0, 0, Math.PI * 0.5],
    });
  }

  return [
    {
      id: 'batch',
      label: `Complete Kits (${specs.setsPerPlate}× 4-Part Sets — 0.00 g Supports)`,
      placements: batchPlacements,
      showPrimeTower: false,
    },
    {
      id: 'coupon',
      label: 'Fit Calibration Set (Coupon + Pin + Wedge)',
      placements: [
        { key: 'bed-coupon', partId: 'test_fit_coupon', materialKey: 'rigid', position: [0, 14, 0] },
        {
          key: 'bed-coupon-pin',
          partId: 'square_pin',
          materialKey: 'accent',
          position: [-8 + pinMidY, -10, 0],
          rotation: [0, 0, Math.PI * 0.5],
        },
        {
          key: 'bed-coupon-wedge',
          partId: 'lock_wedge',
          materialKey: 'accent',
          position: [20 + wedgeMidY, -10, 0],
          rotation: [0, 0, Math.PI * 0.5],
        },
      ],
    },
  ];
}

export function getAssemblyPhases(config: CedarSlatHookConfig): AssemblyPhaseInfo[] {
  const specs = computeDerivedSpecs(config);
  return [
    {
      step: 1,
      title: '1. Print Square-Slot Fit Coupon + Pin + Wedge',
      shortLabel: 'Fit Test',
      summary: `Test all 3 stepped horizontal square through-slots (1/2/3 tactile dashes, ${(config.slotClearanceMm - 0.05).toFixed(2)}/${config.slotClearanceMm.toFixed(2)}/${(config.slotClearanceMm + 0.05).toFixed(2)} mm per side) using the flat-printed square pin and lock wedge.`,
      partsUsed: ['1× Fit Coupon', '1× Square Split-Pin', '1× Lock Wedge'],
      fastenersUsed: 'None — press-fit verification',
      proTip: 'Pick the tightest smooth-sliding square slot before batch printing all sets.',
    },
    {
      step: 2,
      title: '2. Print Square Split-Pin Flat (Zero Supports)',
      shortLabel: 'Square Pin',
      summary: `Print ${config.quantity}× ${config.pinSizeMm.toFixed(1)} mm square split-pins flat so continuous XY fibers wrap around the rear T-stop flange and twin barbed tines (0.00 g supports).`,
      partsUsed: [`${config.quantity}× Square Split-Pins`],
      fastenersUsed: 'Integrated rear T-stop flange + split barbs',
      proTip: `Clears ${specs.drywallClearanceMinMm}–${specs.drywallClearanceMaxMm} mm ahead of rear drywall.`,
    },
    {
      step: 3,
      title: '3. Print Hook Body & Spring Back Sideways',
      shortLabel: 'Body + Spring',
      summary: `Both hook_body and the detached spring_back print flat on their sides with 0.00 g supports — continuous XY perimeters carry full J-hook load and leaf-spring bending.`,
      partsUsed: [
        `${config.quantity}× ${config.rigidMaterial} Hook Bodies`,
        `${config.quantity}× Detached Spring Backs`,
      ],
      fastenersUsed: `Mating ${specs.slotSizeMm.toFixed(2)}×${specs.slotSizeMm.toFixed(2)} mm square slots`,
      proTip: `Push spring_back through the slat gap, seat the square pin from the rear, and slide hook_body onto the front protruding split barbs.`,
    },
    {
      step: 4,
      title: '4. Drive Lock Wedge to Flare Split Pin Open',
      shortLabel: 'Wedge Lock',
      summary: `Slide lock_wedge into the front split slot until the detent bumps click at Y = +8.8 mm. Each barbed tine flares +${config.wedgeSpreadMm.toFixed(2)} mm outward, mechanically preventing pull-out.`,
      partsUsed: [`${config.quantity}× Front Lock Wedges`],
      fastenersUsed: 'Positive split-pin wedge lock (removable via thumb cap)',
      proTip: 'Use the Lock Wedge Insertion slider (0–100%) to inspect pulled vs locked barb engagement.',
    },
  ];
}
