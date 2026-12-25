import type {
  AssemblyPartPlacement,
  AssemblyPhaseInfo,
  BedJobSpec,
  BedPlacement,
  ReferenceSolidBox,
} from '@cad-studio/cad-core';
import { computeDerivedSpecs, type TemplateProjectConfig } from './params';
import type { PartId } from './parts';

export function getReferenceSolids(config: TemplateProjectConfig): ReferenceSolidBox[] {
  return [
    {
      key: 'back-wall',
      size: [config.quantity * 60 + 80, config.backplateHeightMm + 40, 12],
      position: [0, 15, -24],
      colorHex: '#1e293b',
    },
  ];
}

export function getAssemblyPlacements(
  config: TemplateProjectConfig
): AssemblyPartPlacement<PartId>[] {
  const placements: AssemblyPartPlacement<PartId>[] = [];
  const spacing = Math.max(46, config.hookWidthMm + 28);
  const xStart = -((config.quantity - 1) * spacing) * 0.5;

  for (let i = 0; i < config.quantity; i++) {
    const xPos = xStart + i * spacing + config.hookWidthMm * 0.5;
    placements.push({
      key: `hook-${i}`,
      partId: 'wall_hook_body',
      materialKey: 'rigid',
      position: [xPos, 15, -18],
      rotation: [0, -Math.PI * 0.5, 0],
      explodeOffset: [0, 16, 28],
      phaseStep: 2,
      mountOffset: [0, 0, 32],
    });
    placements.push({
      key: `tpu-${i}`,
      partId: 'grip_pad_tpu',
      materialKey: 'tpu',
      position: [xPos, 15, -18],
      rotation: [0, -Math.PI * 0.5, 0],
      explodeOffset: [0, 42, 36],
      phaseStep: 3,
      mountOffset: [0, 28, 32],
    });
  }

  placements.push({
    key: 'fit-coupon',
    partId: 'test_fit_coupon',
    materialKey: 'rigid',
    position: [xStart - 62, -28, 12],
    rotation: [-Math.PI * 0.5, 0, 0],
    explodeOffset: [-18, 0, 12],
    phaseStep: 1,
  });

  return placements;
}

export function getBedJobs(config: TemplateProjectConfig): BedJobSpec<PartId>[] {
  const specs = computeDerivedSpecs(config);
  const stepX = config.backplateThickMm + config.hookDepthMm + 14;
  const stepY = config.backplateHeightMm + 12;
  const cols = Math.max(1, Math.floor((specs.printer.bedXMm - 36) / stepX));

  const batchPlacements: BedPlacement<PartId>[] = [];
  for (let idx = 0; idx < specs.hooksPerPlate; idx++) {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const px = -specs.printer.bedXMm * 0.5 + 24 + c * stepX;
    const py = -specs.printer.bedYMm * 0.5 + 48 + r * stepY;
    batchPlacements.push({ key: `bed-r-${idx}`, partId: 'wall_hook_body', materialKey: 'rigid', position: [px, py, 0] });
    batchPlacements.push({ key: `bed-t-${idx}`, partId: 'grip_pad_tpu', materialKey: 'tpu', position: [px, py, 0] });
  }

  return [
    {
      id: 'batch',
      label: `Hooks (${specs.hooksPerPlate}× Side-Print, 0 Supports)`,
      placements: batchPlacements,
      showPrimeTower: true,
    },
    {
      id: 'coupon',
      label: 'Fit Calibration Coupon (~8 g)',
      placements: [{ key: 'bed-coupon', partId: 'test_fit_coupon', materialKey: 'rigid', position: [0, 0, 0] }],
    },
  ];
}

export function getAssemblyPhases(config: TemplateProjectConfig): AssemblyPhaseInfo[] {
  const specs = computeDerivedSpecs(config);
  return [
    {
      step: 1,
      title: '1. Print Fit Coupon First',
      shortLabel: 'Fit Test',
      summary: 'Print the ~8 g calibration coupon first to verify #6 countersink flush seating and T-slot TPU sliding fit.',
      partsUsed: ['1× Pre-Print Fit Coupon'],
      fastenersUsed: '1× #6 Test Screw',
      proTip: 'Dial T-slot friction before batch printing all hooks.',
    },
    {
      step: 2,
      title: '2. Batch-Print Side-Oriented Hooks',
      shortLabel: 'Hook Bodies',
      summary: `Print ${config.quantity}× rigid hooks lying flat on their side so continuous XY perimeters carry the vertical cantilever load (0.0 g supports).`,
      partsUsed: [`${config.quantity}× ${config.rigidMaterial} Hook Bodies`],
      fastenersUsed: 'Zero supports required',
      proTip: `Print ${specs.hooksPerPlate}× per ${specs.printer.shortName} plate at 0.24 mm walls.`,
    },
    {
      step: 3,
      title: '3. Engage Compliant TPU Saddle',
      shortLabel: 'TPU Grip',
      summary: 'Co-print multi-material or slide the TPU T-anchor rib into the upper saddle cavity so heavy tools cannot slide or scratch.',
      partsUsed: [`${config.quantity}× ${config.tpuMaterial} Saddles`],
      fastenersUsed: 'T-slot mechanical interlock',
      proTip: 'On P3C FlexFeed, 85A TPU boosts grip on smooth metal tool handles.',
    },
    {
      step: 4,
      title: '4. Fasten to Wall Stud or Strip',
      shortLabel: 'Wall Mount',
      summary: `Drive ${specs.screwsTotal} flush #6 × 1-1/4" flat-head screws through top and bottom 82° countersunk pockets.`,
      partsUsed: [`${specs.screwsTotal}× #6 × 1-1/4" Screws`],
      fastenersUsed: `${specs.screwsTotal}× Unified #6 Screws`,
      proTip: 'Use drywall anchors where studs are unavailable.',
    },
  ];
}
